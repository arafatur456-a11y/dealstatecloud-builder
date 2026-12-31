<?php
/**
 * erp-bridge/config.php is written by the platform at every export; this sample shows its shape.
 * It is never served: the folder's .htaccess denies it, and it returns nothing unless the bridge loads it.
 */
if (!defined('DSB_BRIDGE')) {
    http_response_code(404);
    exit;
}

return [
    // The site's id in the ERP (^[a-z0-9][a-z0-9-]{0,31}$) and the shared secret (48 random characters).
    'site_id' => 'aurum',
    'secret' => 'replace-with-48-random-characters-from-the-platform',
    // Stable id of this site, generated once (the ERP refuses a second site with the same uid).
    'site_uid' => '00000000-0000-4000-8000-000000000000',
    'name' => 'Aurum Developments',
    'url' => 'https://aurum.example',
    // The ERP's address; leads are queued until it is set.
    'erp_url' => 'https://erp.example',
    // Optional:
    // 'platform_url' => 'https://platform.example',   // sends the owner's dashboard a copy of each enquiry
    // 'storage' => 'auto',              // auto | sqlite | json
    // 'storage_dir' => '/home/user/private/erp-bridge-storage',   // outside public_html when possible
    // 'client_ip_header' => 'CF-Connecting-IP',                   // only behind that CDN
    // 'allowed_origins' => ['https://www.aurum.example'],
    // 'min_elapsed_ms' => 1500,
];
