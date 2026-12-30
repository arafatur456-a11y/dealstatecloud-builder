<?php
/**
 * The demos offered by the "One Click Demo Import" plugin (Appearance → Import Demo Data), besides the theme's own
 * Appearance → Import a demo, which needs no plugin and offers every design.
 *
 * Each design here has a package in dist/designs/<design>/demo-import/ (from packages/templates/<design>/demo-import):
 *
 *   content.xml     WordPress export (WXR): pages with their Elementor layout, listings, projects with units, agents, posts
 *   customizer.dat  the design, languages, digits and brand, as the Customizer Export/Import format has them
 *   media.json      the demo's pictures: type, size, alternative texts and photo credits
 *   demo.json       what is in the package: pages, their Elementor widgets and the forms
 *
 * tests/demo-package.php writes them from the demo; inc/Site/DemoPackages.php registers and runs them.
 *
 * To offer another design: write its package and add a line with the plugin's filter categories.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

return array(
	'agent-houzez-crm-blue'        => array( 'Broker / Agent', 'Bilingual EN-AR' ),
	'agent-houzez-olive-editorial' => array( 'Broker / Agent', 'Luxury', 'Bilingual EN-AR' ),
	'agent-houzez-sky-modern'      => array( 'Broker / Agent', 'Bilingual EN-AR' ),
	'agent-houzez-amber-pro'       => array( 'Broker / Agent', 'Luxury', 'Bilingual EN-AR' ),
);
