<?php
/**
 * DealState site ↔ ERP bridge (erp-bridge/index.php on the customer's host).
 *
 * Speaks the livix-saas WordPress plugin's contract, so the ERP treats this static site like a connected
 * WordPress site. The site's .htaccess rewrites /wp-json/livix-saas/v1/<route> here as ?route=<route>.
 *
 *   GET  (namespace index)        route list, as WordPress answers /wp-json/livix-saas/v1
 *   POST site/handshake            X-Internal-Secret → site_uid, erp_site_id, name, url, plugin_version
 *   GET  contacts|pipeline|activities   X-Internal-Secret → empty lists (leads are pushed, never pulled)
 *   POST lead                      the site's own forms (same origin): validate, queue, answer, deliver
 *   GET  flush                     delivers due leads (for a hosting cron job)
 *   GET  health                    reachability and delivery status for the platform (counts only)
 *
 * Needs PHP 7.4+, json, and pdo_sqlite or a writable folder for the JSON fallback. config.php (site id,
 * secret, ERP address) is written at export and never served.
 */
declare(strict_types=1);

define('DSB_BRIDGE', true);
require __DIR__ . '/lib/version.php';
require __DIR__ . '/lib/http.php';
require __DIR__ . '/lib/store.php';
require __DIR__ . '/lib/lead.php';
require __DIR__ . '/lib/push.php';
require __DIR__ . '/lib/platform.php';

const DSB_NAMESPACE = 'livix-saas/v1';

function dsb_load_config(): array
{
    $file = __DIR__ . '/config.php';
    $config = is_file($file) ? require $file : [];
    return is_array($config) ? $config : [];
}

function dsb_configured(array $config): bool
{
    foreach (['site_id', 'secret', 'site_uid', 'url'] as $key) {
        if (!is_string($config[$key] ?? null) || $config[$key] === '') {
            return false;
        }
    }
    return strlen($config['secret']) >= 24;
}

/**
 * 'after' (default): answer first, then deliver (Apache/LiteSpeed keep running after the answer).
 * 'before': deliver, then answer. Serverless hosts (Vercel) freeze the process once it has answered.
 */
function dsb_deliver_first(array $config): bool
{
    return ($config['delivery'] ?? 'after') === 'before';
}

/** Seconds a delivery may take while the visitor or the platform waits for the answer. */
const DSB_INLINE_BUDGET = 8.0;

function dsb_load_forms(): array
{
    $spec = json_decode((string) @file_get_contents(__DIR__ . '/forms.json'), true);
    return is_array($spec) && is_array($spec['forms'] ?? null) ? $spec : ['forms' => []];
}

function dsb_secret_ok(array $config): bool
{
    $supplied = dsb_header('X-Internal-Secret');
    return $supplied !== '' && hash_equals((string) $config['secret'], $supplied);
}

/** Same host as the page that posted (the browser sends Origin on POST); other sites may not post leads. */
function dsb_same_origin(array $config): bool
{
    $origin = dsb_header('Origin');
    if ($origin === '') {
        return true;
    }
    $host = strtolower((string) parse_url($origin, PHP_URL_HOST));
    $port = parse_url($origin, PHP_URL_PORT);
    $origin_host = $host . ($port ? ':' . $port : '');
    $allowed = [strtolower(dsb_header('Host')), strtolower((string) parse_url((string) ($config['url'] ?? ''), PHP_URL_HOST))];
    foreach ((array) ($config['allowed_origins'] ?? []) as $extra) {
        $allowed[] = strtolower((string) parse_url((string) $extra, PHP_URL_HOST));
    }
    return in_array($origin_host, $allowed, true) || in_array($host, $allowed, true);
}

function dsb_route_index(): void
{
    $routes = ['/' . DSB_NAMESPACE => ['namespace' => DSB_NAMESPACE, 'methods' => ['GET']]];
    foreach (['site/handshake' => ['POST'], 'contacts' => ['GET'], 'pipeline' => ['GET'], 'activities' => ['GET'], 'lead' => ['POST'], 'health' => ['GET']] as $route => $methods) {
        $routes['/' . DSB_NAMESPACE . '/' . $route] = ['namespace' => DSB_NAMESPACE, 'methods' => $methods];
    }
    dsb_send_json(200, ['namespace' => DSB_NAMESPACE, 'routes' => $routes]);
}

function dsb_route_handshake(array $config, DsbStore $store): void
{
    if (!$store->hit('handshake|' . dsb_client_ip($config), 20, 3600, time())) {
        dsb_error('rate_limited', 'Too many connection attempts. Try again later.', 429, [], ['Retry-After' => '600']);
        return;
    }
    if (!dsb_secret_ok($config)) {
        dsb_error('wrong_secret', 'The internal key is not correct for this website.', 403);
        return;
    }
    $store->setMeta('connected', ['at' => time()]);
    dsb_ok([
        'site_uid' => $config['site_uid'],
        'erp_site_id' => $config['site_id'],
        'name' => (string) ($config['name'] ?? ''),
        'url' => rtrim((string) $config['url'], '/') . '/',
        'plugin_version' => DSB_BRIDGE_PLUGIN_VERSION,
        'client' => DSB_BRIDGE_CLIENT,
        'users' => null,
    ]);
    // Leads that arrived before the site was connected were refused by the ERP; send them now. The ERP saves
    // the connection only after it reads this answer, so wait a moment, and once more if it still does not
    // know the key. Where work cannot go on after the answer, the next lead, health check or flush sends them.
    if ($store->counts()['pending'] === 0) {
        return;
    }
    if (dsb_deliver_first($config)) {
        $store->wake();
        return;
    }
    dsb_finish_response();
    foreach ([2, 6] as $wait) {
        sleep($wait);
        $store->wake();
        $result = dsb_flush($config, dsb_load_forms(), $store);
        if (($result['code'] ?? '') !== 'bad_signature') {
            break;
        }
    }
}

function dsb_route_lead(array $config, DsbStore $store): void
{
    if (dsb_method() !== 'POST') {
        dsb_error('method', 'Use POST.', 405, [], ['Allow' => 'POST']);
        return;
    }
    if (!dsb_same_origin($config)) {
        dsb_error('origin', 'Forms can only be sent from this website.', 403);
        return;
    }
    $now = time();
    $ip = dsb_client_ip($config);
    if (!$store->hit('lead|' . $ip, 8, 600, $now) || !$store->hit('lead|all', 300, 3600, $now)) {
        dsb_error('rate_limited', 'Too many requests. Please try again in a few minutes.', 429, [], ['Retry-After' => '300']);
        return;
    }
    $body = dsb_body(32768);
    if ($body === null) {
        dsb_error('too_large', 'The form is too large.', 413);
        return;
    }
    $input = json_decode($body, true);
    if (!is_array($input)) {
        dsb_error('invalid_json', 'The request is not valid JSON.', 400);
        return;
    }
    // Bots: the hidden "website" field is filled, or the form was sent faster than a person can type.
    // They get the same answer as people, so they learn nothing, but nothing is stored or sent.
    $elapsed = is_numeric($input['elapsed_ms'] ?? null) ? (int) $input['elapsed_ms'] : 0;
    if ((is_string($input['hp'] ?? null) && trim($input['hp']) !== '') || $elapsed < (int) ($config['min_elapsed_ms'] ?? 1500)) {
        $spam = $store->meta('spam') ?? ['count' => 0];
        $store->setMeta('spam', ['count' => (int) $spam['count'] + 1, 'at' => $now]);
        dsb_ok();
        return;
    }
    $spec = dsb_load_forms();
    $result = dsb_validate_lead($input, $spec, $config, $now);
    if (isset($result['errors'])) {
        dsb_error('invalid', 'Some fields need attention.', 422, ['errors' => $result['errors']]);
        return;
    }
    $id = $store->nextId(dsb_id_floor($now));
    if ($id > DSB_ID_MAX) {
        error_log('[dsb-bridge] lead ids exhausted');
        dsb_error('unavailable', 'The form cannot be sent right now.', 503);
        return;
    }
    $store->enqueue($id, $result['lead'], $now);
    dsb_platform_add($config, $store, $id, $result['lead']);
    if (dsb_deliver_first($config)) {
        // The lead is queued either way, so the visitor's answer does not depend on the ERP.
        dsb_platform_flush($config, $store);
        dsb_flush($config, $spec, $store, DSB_INLINE_BUDGET);
        dsb_ok(['received' => true]);
        return;
    }
    dsb_ok(['received' => true]);
    dsb_finish_response();
    dsb_platform_flush($config, $store);
    dsb_flush($config, $spec, $store);
}

function dsb_route_health(array $config, ?DsbStore $store): void
{
    $configured = dsb_configured($config);
    $inline = $configured && $store && dsb_deliver_first($config) && $store->counts()['pending'] > 0;
    if ($inline) {
        dsb_flush($config, dsb_load_forms(), $store, DSB_INLINE_BUDGET);
    }
    $data = [
        'client' => DSB_BRIDGE_CLIENT,
        'plugin_version' => DSB_BRIDGE_PLUGIN_VERSION,
        'php' => PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION,
        'configured' => $configured,
        'erp' => dsb_push_url($config) !== '',
        'storage' => $store ? $store->kind() : 'unwritable',
    ];
    if ($store) {
        $connected = $store->meta('connected');
        $last = $store->meta('last_push');
        $data['connected_at'] = $connected ? dsb_iso((int) $connected['at']) : null;
        $data['queue'] = $store->counts();
        $data['last_push'] = $last ? ['at' => dsb_iso((int) $last['at']), 'ok' => (bool) $last['ok'], 'code' => (string) $last['code']] : null;
    }
    dsb_send_json($configured && $store ? 200 : 503, array_merge(['success' => $configured && $store !== null], $data));
    if (!$inline && $configured && $store && ($data['queue']['pending'] ?? 0) > 0 && !dsb_deliver_first($config)) {
        dsb_finish_response();
        dsb_flush($config, dsb_load_forms(), $store, 10.0);
    }
    if ($configured && $store && !empty($store->meta('platform')['items'])) {
        dsb_finish_response();
        dsb_platform_flush($config, $store);
    }
}

function dsb_main(): void
{
    $route = trim((string) ($_GET['route'] ?? ''), '/');
    $method = dsb_method();
    $config = dsb_load_config();
    $store = dsb_configured($config) ? dsb_open_store($config) : null;

    if ($route === 'health') {
        dsb_route_health($config, $store);
        return;
    }
    if (!dsb_configured($config)) {
        dsb_error('no_internal_secret', 'This website is not set up for the ERP yet.', 422);
        return;
    }
    if ($route === '' && $method === 'GET') {
        dsb_route_index();
        return;
    }
    if ($store === null) {
        dsb_error('storage', 'The website cannot store data right now.', 503);
        return;
    }
    switch ($route) {
        case 'site/handshake':
            if ($method !== 'POST') {
                break;
            }
            dsb_route_handshake($config, $store);
            return;
        case 'lead':
            dsb_route_lead($config, $store);
            return;
        case 'contacts':
        case 'pipeline':
        case 'activities':
            if ($method !== 'GET') {
                break;
            }
            if (!dsb_secret_ok($config)) {
                dsb_error('forbidden', 'This request needs the website internal key.', 401);
                return;
            }
            $empty = ['contacts' => ['contacts' => [], 'total' => 0], 'pipeline' => ['stages' => []], 'activities' => ['activities' => []]];
            dsb_ok($empty[$route]);
            return;
        case 'flush':
            if (!$store->hit('flush|all', 60, 3600, time())) {
                dsb_error('rate_limited', 'Too many requests.', 429);
                return;
            }
            dsb_platform_flush($config, $store);
            dsb_ok(['flush' => dsb_flush($config, dsb_load_forms(), $store), 'queue' => $store->counts()]);
            return;
    }
    dsb_error('no_route', 'No route was found matching the URL and request method.', 404);
}

try {
    dsb_main();
} catch (Throwable $error) {
    error_log('[dsb-bridge] ' . $error->getMessage());
    if (!headers_sent()) {
        dsb_error('error', 'The website could not handle this request.', 500);
    }
}
