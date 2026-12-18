<?php
/**
 * The main template. Until W3 adds the theme's own pages, it shows the chosen design's demo home page, built
 * from the demo site's config and content by the theme's PHP renderer (inc/Render).
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

get_header();

$dealstate_page = DealState\Theme::page();
if ( $dealstate_page ) {
	// Rendered by mustache.php from the design's templates, which escape every value they print.
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo implode( "\n", $dealstate_page['sections'] ) . "\n";
} else {
	echo '<p>' . esc_html__( 'This design has no demo page.', 'dealstate' ) . '</p>';
}

get_footer();
