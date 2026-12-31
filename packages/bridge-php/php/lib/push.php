<?php
/**
 * Delivery of queued leads to the ERP: POST {erp_url}/api/sync/wordpress, signed exactly like livix-saas
 * (includes/erp-push.php): HMAC-SHA256 of "timestamp.body" with the site's secret, which is never sent.
 *
 * Outcomes, as in the plugin: 2xx or 409 (this exact batch already arrived) = delivered; 5xx, 429 or no
 * answer = retry with a growing delay (1, 2, 4 … 60 minutes); other 4xx (site not connected yet, wrong
 * key) = retry hourly, because connecting the site fixes it and no lead may be lost; 413 and 422 = the
 * ERP will never accept this batch, so its leads are marked failed and shown in the platform's log.
 */
if (!defined('DSB_BRIDGE')) {
    http_response_code(404);
    exit;
}

const DSB_PUSH_BATCH = 50; // leads per request; each lead is one or two events (the ERP allows 200)

function dsb_push_url(array $config): string
{
    $base = rtrim(trim((string) ($config['erp_url'] ?? '')), '/');
    return preg_match('#^https?://[^\s/]+#i', $base) ? $base . '/api/sync/wordpress' : '';
}

/** Sends one signed body (to the ERP unless $url says otherwise); returns [http status (0 = no answer), decoded answer]. */
function dsb_push_send(array $config, string $body, string $url = '', int $timeout = 15): array
{
    $timestamp = (string) time();
    $headers = [
        'Content-Type: application/json',
        'Accept: application/json',
        'User-Agent: ' . DSB_BRIDGE_CLIENT,
        'X-Livix-Site: ' . (string) $config['site_id'],
        'X-Livix-Timestamp: ' . $timestamp,
        'X-Livix-Signature: sha256=' . hash_hmac('sha256', $timestamp . '.' . $body, (string) $config['secret']),
    ];
    $url = $url !== '' ? $url : dsb_push_url($config);
    if (function_exists('curl_init')) {
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => $timeout,
        ]);
        $answer = curl_exec($curl);
        $status = $answer === false ? 0 : (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $error = $answer === false ? curl_error($curl) : '';
        curl_close($curl);
    } else {
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => implode("\r\n", $headers),
            'content' => $body,
            'timeout' => $timeout,
            'follow_location' => 0,
            'ignore_errors' => true,
        ]]);
        $answer = @file_get_contents($url, false, $context);
        $status = 0;
        foreach ($http_response_header ?? [] as $line) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $match)) {
                $status = (int) $match[1];
            }
        }
        $error = $answer === false ? 'no answer' : '';
    }
    $decoded = is_string($answer) ? json_decode($answer, true) : null;
    return [$status, is_array($decoded) ? $decoded : ['message' => $error]];
}

/**
 * Delivers due leads, a few batches at most within about $budget seconds. Only one delivery runs at a time
 * (others return at once). Returns a status summary, also saved as meta "last_push" for the health route.
 */
function dsb_flush(array $config, array $spec, DsbStore $store, float $budget = 20.0): array
{
    $started = microtime(true);
    if (dsb_push_url($config) === '' || (string) ($config['secret'] ?? '') === '') {
        return ['ok' => false, 'code' => 'not_configured', 'sent' => 0];
    }
    $dir = (string) ($config['storage_dir'] ?? '') !== '' ? (string) $config['storage_dir'] : dirname(__DIR__) . '/storage';
    $lock = @fopen($dir . '/flush.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX | LOCK_NB)) {
        return ['ok' => true, 'code' => 'busy', 'sent' => 0];
    }
    $summary = ['ok' => true, 'code' => '', 'sent' => 0];
    try {
        while (microtime(true) - $started < $budget) {
            $now = time();
            $rows = $store->due($now, DSB_PUSH_BATCH);
            if (!$rows) {
                break;
            }
            $events = [];
            $ids = [];
            foreach ($rows as $row) {
                if (!is_array($row['lead']) || !isset($row['lead']['contact'])) {
                    $store->failed([$row['id']], 'damaged');
                    continue;
                }
                $ids[] = $row['id'];
                foreach (dsb_lead_events($row['id'], $row['lead'], $spec) as $event) {
                    $events[] = $event;
                }
            }
            if (!$events) {
                continue;
            }
            $body = (string) json_encode([
                'plugin_version' => DSB_BRIDGE_PLUGIN_VERSION,
                'client' => DSB_BRIDGE_CLIENT,
                'site_uid' => (string) $config['site_uid'],
                'events' => $events,
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            [$status, $answer] = dsb_push_send($config, $body);
            $code = (string) ($answer['code'] ?? '');
            if (($status >= 200 && $status < 300) || $status === 409) {
                $store->delivered($ids, $now);
                $summary['sent'] += count($ids);
                $code = '';
            } elseif ($status === 413 || $status === 422) {
                $store->failed($ids, $code !== '' ? $code : 'http_' . $status);
            } else {
                if ($status >= 300 && $status < 400) {
                    $code = 'redirect';
                } elseif ($status === 0) {
                    $code = 'unreachable';
                }
                $tries = max(array_column($rows, 'tries')) + 1;
                $delay = ($status >= 400 && $status < 500 && $status !== 429) ? 3600 : min(3600, 60 * (2 ** min($tries - 1, 6)));
                $store->retry($ids, $now + $delay, $code !== '' ? $code : 'http_' . $status);
            }
            $summary['ok'] = $code === '';
            $summary['code'] = $code;
            $summary['http'] = $status;
            $store->setMeta('last_push', [
                'at' => $now,
                'ok' => $code === '',
                'http' => $status,
                'code' => $code !== '' ? $code : '',
                'message' => $code !== '' ? dsb_cut((string) ($answer['message'] ?? ''), 300) : '',
            ]);
            if ($code !== '') {
                break;
            }
        }
        $store->prune(time(), 30);
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
    // A lead queued after this run's last look found the lock taken and left its delivery to this run: look once
    // more now that the lock is free (that lead was queued before its own try failed, so it shows here). If another
    // request takes the lock first, it sends the lead and this call answers "busy".
    $left = $budget - (microtime(true) - $started);
    if ($summary['code'] === '' && $left > 0 && $store->due(time(), 1)) {
        $more = dsb_flush($config, $spec, $store, $left);
        $summary['sent'] += $more['sent'];
        if ($more['code'] !== 'busy') {
            $summary = array_merge($summary, array_diff_key($more, ['sent' => 0]));
        }
    }
    return $summary;
}
