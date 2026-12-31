<?php
/**
 * A copy of each enquiry for the owner's dashboard: POST {platform_url}/api/public/leads, signed like the ERP push
 * (HMAC-SHA256 of "timestamp.body" with the site's secret, which is never sent). The ERP delivery (push.php) does
 * not depend on it. What cannot be sent waits here, at most 50 enquiries, and goes with the next one or the next
 * health check; the copy is dropped as soon as the dashboard has it.
 */
if (!defined('DSB_BRIDGE')) {
    http_response_code(404);
    exit;
}

const DSB_PLATFORM_KEEP = 50;

function dsb_platform_url(array $config): string
{
    $base = rtrim(trim((string) ($config['platform_url'] ?? '')), '/');
    return preg_match('#^https?://[^\s/]+#i', $base) ? $base . '/api/public/leads' : '';
}

/** Changes the waiting list under a lock (two enquiries can arrive at once); returns the list. */
function dsb_platform_queue(array $config, DsbStore $store, callable $change): array
{
    $dir = (string) ($config['storage_dir'] ?? '') !== '' ? (string) $config['storage_dir'] : dirname(__DIR__) . '/storage';
    $lock = @fopen($dir . '/platform.lock', 'c');
    if ($lock !== false) {
        flock($lock, LOCK_EX);
    }
    try {
        $meta = $store->meta('platform');
        $items = $change(is_array($meta['items'] ?? null) ? $meta['items'] : []);
        $store->setMeta('platform', ['items' => $items]);
        return $items;
    } finally {
        if ($lock !== false) {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}

function dsb_platform_add(array $config, DsbStore $store, int $id, array $lead): void
{
    if (dsb_platform_url($config) === '') {
        return;
    }
    dsb_platform_queue($config, $store, static function (array $items) use ($id, $lead): array {
        $items[] = ['id' => $id, 'lead' => $lead];
        return array_slice($items, -DSB_PLATFORM_KEEP);
    });
}

/** Sends what waits. An answer other than "try again" ends a copy's wait: 2xx has it, 413 and 422 never will. */
function dsb_platform_flush(array $config, DsbStore $store): void
{
    $url = dsb_platform_url($config);
    $meta = $url !== '' ? $store->meta('platform') : null;
    $items = is_array($meta['items'] ?? null) ? $meta['items'] : [];
    if (!$items) {
        return;
    }
    $body = (string) json_encode(['site_uid' => (string) $config['site_uid'], 'leads' => $items], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    [$status] = dsb_push_send($config, $body, $url, 6);
    if (($status >= 200 && $status < 300) || $status === 413 || $status === 422) {
        $sent = array_column($items, 'id');
        dsb_platform_queue($config, $store, static function (array $now) use ($sent): array {
            return array_values(array_filter($now, static function ($item) use ($sent): bool {
                return !in_array($item['id'] ?? 0, $sent, true);
            }));
        });
    }
}
