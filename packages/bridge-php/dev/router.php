<?php
/**
 * Router for PHP's built-in server (local preview and tests only, never exported):
 *   php -S 127.0.0.1:8080 -t <site folder> packages/bridge-php/dev/router.php
 * Does what the site's .htaccess does on Apache/LiteSpeed: /wp-json/livix-saas/v1/<route> goes to the
 * bridge, and only erp-bridge/index.php may be requested inside erp-bridge/.
 */
$path = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
$root = (string) $_SERVER['DOCUMENT_ROOT'];
$bridge = $root . '/erp-bridge/index.php';

if (preg_match('#^/wp-json/livix-saas/v1/?(.*)$#', $path, $match)) {
    $_GET['route'] = $match[1];
    chdir(dirname($bridge));
    require $bridge;
    return true;
}
if ($path === '/erp-bridge/index.php') {
    chdir(dirname($bridge));
    require $bridge;
    return true;
}
if (strpos($path, '/erp-bridge/') === 0) {
    http_response_code(403);
    echo 'Forbidden';
    return true;
}
return false;
