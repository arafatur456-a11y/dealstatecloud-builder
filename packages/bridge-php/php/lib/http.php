<?php
/**
 * Request and response helpers. Answers use the shapes the ERP already parses from WordPress:
 * success bodies carry "success": true, errors are WP_Error-like {code: "livix_*", message, data: {status}}.
 */
if (!defined('DSB_BRIDGE')) {
    http_response_code(404);
    exit;
}

function dsb_send_json(int $status, array $data, array $headers = []): void
{
    $body = (string) json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    // With a length and "close", the caller has the whole answer even when this script keeps running after it
    // (delivering a lead) on a server without fastcgi_finish_request().
    header('Content-Length: ' . strlen($body));
    header('Connection: close');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    foreach ($headers as $name => $value) {
        header($name . ': ' . $value);
    }
    echo $body;
}

function dsb_ok(array $data = [], int $status = 200): void
{
    dsb_send_json($status, array_merge(['success' => true], $data));
}

/** Error in the WordPress REST shape, plus "success": false for the site's own forms. */
function dsb_error(string $code, string $message, int $status, array $extra = [], array $headers = []): void
{
    dsb_send_json($status, array_merge([
        'success' => false,
        'code' => 'livix_' . $code,
        'message' => $message,
        'data' => ['status' => $status],
    ], $extra), $headers);
}

function dsb_method(): string
{
    return strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
}

function dsb_header(string $name): string
{
    $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    return isset($_SERVER[$key]) ? trim((string) $_SERVER[$key]) : '';
}

/**
 * The visitor's IP for rate limits. Only REMOTE_ADDR is trusted unless the site's config names the header a
 * CDN sets (for example CF-Connecting-IP behind Cloudflare); a forwarded header is never trusted blindly.
 */
function dsb_client_ip(array $config): string
{
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $header = (string) ($config['client_ip_header'] ?? '');
    if ($header !== '' && dsb_header($header) !== '') {
        $ip = trim(explode(',', dsb_header($header))[0]);
    }
    return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : 'unknown';
}

/** Reads the request body, at most $limit bytes; null when it is larger. */
function dsb_body(int $limit): ?string
{
    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > $limit) {
        return null;
    }
    $body = (string) file_get_contents('php://input', false, null, 0, $limit + 1);
    return strlen($body) > $limit ? null : $body;
}

/**
 * Sends the response to the visitor now and keeps running (to deliver the lead to the ERP), so a slow ERP
 * never slows the form down.
 */
function dsb_finish_response(): void
{
    if (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
        return;
    }
    if (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
        return;
    }
    ignore_user_abort(true);
    while (ob_get_level() > 0) {
        ob_end_flush();
    }
    flush();
}

/** ISO 8601 in UTC, as the ERP stores dates. */
function dsb_iso(int $time): string
{
    return gmdate('Y-m-d\TH:i:s\Z', $time);
}
