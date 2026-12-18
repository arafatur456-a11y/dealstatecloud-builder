<?php
/**
 * Every page: the site's pages (/en/…, /ar/…) with their sections, the 404 page, Elementor's preview of a site
 * page, and WordPress's own posts and pages inside the design's header and footer.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

get_header();

$dealstate_page    = DealState\Theme::page();
$dealstate_request = DealState\Site\Router::request();
if ( $dealstate_page && 'edit' === ( $dealstate_request['kind'] ?? '' ) ) {
	// Elementor's preview of a site page: Elementor draws the page's widgets here.
	while ( have_posts() ) {
		the_post();
		the_content();
	}
} elseif ( $dealstate_page && 'wp' !== ( $dealstate_request['kind'] ?? '' ) ) {
	// Rendered by mustache.php from the design's templates, which escape every value they print.
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo implode( "\n", $dealstate_page['sections'] ) . "\n";
} else {
	echo '<section class="section c-text"><div class="container"><div class="c-text__inner">';
	if ( have_posts() ) {
		while ( have_posts() ) {
			the_post();
			echo '<article ';
			post_class();
			echo '>';
			the_title( is_singular() ? '<h1>' : '<h2><a href="' . esc_url( get_permalink() ) . '">', is_singular() ? '</h1>' : '</a></h2>' );
			echo '<div class="prose">';
			if ( is_singular() ) {
				the_content();
				wp_link_pages();
			} else {
				the_excerpt();
			}
			echo '</div></article>';
		}
		the_posts_pagination();
	}
	echo '</div></div></section>';
}

get_footer();
