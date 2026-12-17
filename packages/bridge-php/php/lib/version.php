<?php
/**
 * Versions the bridge reports. DSB_BRIDGE_PLUGIN_VERSION is the livix-saas version whose ERP contract the
 * bridge implements: the ERP gates features on it (1.19.0+) and shows it on its Websites page.
 */
if (!defined('DSB_BRIDGE')) {
    http_response_code(404);
    exit;
}

const DSB_BRIDGE_VERSION = '1.0.0';
const DSB_BRIDGE_PLUGIN_VERSION = '1.24.0';
const DSB_BRIDGE_CLIENT = 'dsb-bridge/' . DSB_BRIDGE_VERSION;
