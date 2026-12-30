<?php
/**
 * DealState theme bootstrap.
 *
 * The designs' templates, styles, fonts and browser runtime are generated into dist/ by `npm run build:theme`
 * from the same files the static sites (Format A) are built from; see docs/ARCHITECTURE.md §7.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

define( 'DEALSTATE_VERSION', '1.0.0' );
define( 'DEALSTATE_DIR', __DIR__ );
define( 'DEALSTATE_DIST', __DIR__ . '/dist' );

if ( ! is_readable( __DIR__ . '/vendor/autoload.php' ) || ! is_readable( DEALSTATE_DIST . '/designs.json' ) ) {
	// A copy of the source folder without its build: say so instead of failing on every page.
	add_action(
		'admin_notices',
		static function () {
			echo '<div class="notice notice-error"><p>' . esc_html__( 'The DealState theme is not built. Install the theme from its release ZIP, or run "composer install --no-dev" and "npm run build:theme".', 'dealstate' ) . '</p></div>';
		}
	);
	return;
}

require __DIR__ . '/vendor/autoload.php';
require __DIR__ . '/inc/autoload.php';
require __DIR__ . '/inc/Theme.php';
require __DIR__ . '/inc/Site/Settings.php';
require __DIR__ . '/inc/Site/Router.php';
require __DIR__ . '/inc/Site/Sitemap.php';
require __DIR__ . '/inc/Site/Pages.php';
require __DIR__ . '/inc/Site/PagesAdmin.php';
require __DIR__ . '/inc/Site/Importer.php';
require __DIR__ . '/inc/Site/ImporterAdmin.php';
require __DIR__ . '/inc/Site/DemoPackages.php';
require __DIR__ . '/inc/Site/Profiles.php';
require __DIR__ . '/inc/Site/ProfilesAdmin.php';
require __DIR__ . '/inc/Editor/Document.php';
require __DIR__ . '/inc/Editor/Elementor.php';
require __DIR__ . '/inc/Leads/Plugin.php';
require __DIR__ . '/inc/Leads/Intake.php';

DealState\Theme::boot();
DealState\Site\Settings::boot();
DealState\Site\Router::boot();
DealState\Site\Pages::boot();
DealState\Site\PagesAdmin::boot();
DealState\Site\ImporterAdmin::boot();
DealState\Site\DemoPackages::boot( require __DIR__ . '/demo-import.php' );
DealState\Site\Profiles::boot();
DealState\Site\ProfilesAdmin::boot();
DealState\Editor\Elementor::boot();
DealState\Leads\Intake::boot();
DealState\Content\Model::boot();
DealState\Content\ErpRecord::boot();
DealState\Content\Admin::boot();
