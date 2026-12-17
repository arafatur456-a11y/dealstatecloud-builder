<?php
/**
 * Vercel entry for the ERP bridge (exported as api/erp-bridge.php, run by the vercel-php runtime).
 *
 * The runtime starts PHP's built-in server with this file as the router, and vercel.json sends both
 * /wp-json/livix-saas/v1/<route> and /erp-bridge/index.php here. The route comes from ?route= when the
 * platform passes the rewritten address, else from the original path.
 */
$dsb_uri = (string) ($_SERVER['REQUEST_URI'] ?? '');
if (!isset($_GET['route'])) {
    $dsb_path = (string) parse_url($dsb_uri, PHP_URL_PATH);
    if (preg_match('#^/wp-json/livix-saas/v1/?(.*)$#', $dsb_path, $dsb_match)) {
        $_GET['route'] = rawurldecode($dsb_match[1]);
    }
}
require __DIR__ . '/../erp-bridge/index.php';
