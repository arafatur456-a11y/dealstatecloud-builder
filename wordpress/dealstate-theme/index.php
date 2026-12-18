<?php
/**
 * The main template. Until W3 adds the theme's own pages, it shows the chosen design's demo home page,
 * rendered from the design's templates by mustache.php.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

get_header();

$dealstate_demo = DealState\Theme::demo();
if ( $dealstate_demo ) {
	$dealstate_templates = DealState\Theme::templates();
	foreach ( $dealstate_demo->sections as $dealstate_section ) {
		// Rendered by mustache.php from the design's templates, which escape every value they print.
		// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		echo $dealstate_templates->section( (string) $dealstate_section->type, $dealstate_section->view ) . "\n";
	}
} else {
	echo '<p>' . esc_html__( 'This design has no demo page.', 'dealstate' ) . '</p>';
}

get_footer();
