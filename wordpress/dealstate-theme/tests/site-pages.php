<?php
/**
 * Site pages without Elementor (run with `wp eval-file`, the design as argument):
 *
 * 1. making every page editable (its post and Elementor layout made from the demo) changes no page;
 * 2. reading the sections back from the Elementor layout, as a save does, changes no page;
 * 3. an edited text, a hidden section and a section's id reach the page; "back to the demo" restores it.
 *
 *   .tmp/wordpress/wp eval-file wordpress/dealstate-theme/tests/site-pages.php dev-skyline
 *
 * @package DealState
 */

use DealState\Editor\Document;
use DealState\Site\Pages;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.WP.GlobalVariablesOverride.Prohibited -- WP-CLI passes the arguments in $args.
$design = $args[0] ?? 'dev-skyline';
set_theme_mod( 'dealstate_design', $design );
$failures = 0;
$check    = static function ( bool $ok, string $what ) use ( &$failures ): void {
	if ( ! $ok ) {
		++$failures;
	}
	printf( "%s %s\n", $ok ? '✓' : '✗', $what );
};
$remove   = static function () use ( $design ): void {
	foreach ( get_posts( array( 'post_type' => Pages::TYPE, 'post_status' => 'any', 'posts_per_page' => -1, 'fields' => 'ids' ) ) as $id ) { // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		wp_delete_post( $id, true );
	}
};
$render   = static function (): array {
	$site = Theme::build_site();
	$out  = array();
	foreach ( array( 'en', 'ar' ) as $lang ) {
		foreach ( $site->pages() as $page ) {
			$out[ $lang . '/' . $page['path'] ] = implode( "\n", $site->page_view( $lang, $page )['sections'] );
		}
	}
	return $out;
};
$same     = static function ( array $a, array $b ): array {
	return array_keys( array_diff_assoc( $a, $b ) + array_diff_assoc( $b, $a ) );
};

$remove();
$demo = $render();

$keys = array_keys( Pages::active() );
foreach ( $keys as $key ) {
	Pages::create( $design, $key );
}
$check( ! in_array( 0, Pages::active(), true ), sprintf( '%s: every page (%s) has its post', $design, implode( ', ', $keys ) ) );
$diff = $same( $demo, $render() );
$check( ! $diff, sprintf( '%s: %d pages (EN/AR) unchanged after making them editable%s', $design, count( $demo ), $diff ? ' — ' . implode( ', ', $diff ) : '' ) );

// What a save in Elementor does: the layout's widgets become the sections.
foreach ( Pages::active() as $key => $id ) {
	$layout = json_decode( (string) get_post_meta( $id, '_elementor_data', true ), true );
	Pages::store( $id, Document::sections( $design, (array) $layout ) );
}
$diff = $same( $demo, $render() );
$check( ! $diff, sprintf( '%s: unchanged after reading the sections back from the Elementor layout%s', $design, $diff ? ' — ' . implode( ', ', $diff ) : '' ) );

// Edits: the home page's first text, its second section hidden, its last section's id.
$id     = Pages::find( $design, 'home' );
$layout = json_decode( (string) get_post_meta( $id, '_elementor_data', true ), true );
$widget = &$layout[0]['elements'][0]['elements'];
$text   = null;
foreach ( $widget[0]['settings'] as $name => $value ) {
	if ( preg_match( '/__en$/', $name ) && is_string( $value ) && '' !== $value ) {
		$text = $name;
		break;
	}
}
$widget[0]['settings'][ $text ]      = 'Edited in WordPress 7341';
$hidden                              = $widget[1]['settings']['dsb_uid'];
$widget[1]['settings']['dsb_enabled'] = '';
$last                                = count( $widget ) - 1;
$widget[ $last ]['settings']['dsb_uid'] = 'Talk To Us!';
unset( $widget );
Pages::store( $id, Document::sections( $design, $layout ) );
$site = Theme::build_site();
$home = $site->page( '' );
$en   = implode( "\n", $site->page_view( 'en', $home )['sections'] );
$check( false !== strpos( $en, 'Edited in WordPress 7341' ), sprintf( '%s: an edited text (%s) shows on the home page', $design, $text ) );
$check( false === strpos( $en, 'id="' . $hidden . '"' ), sprintf( '%s: a hidden section (#%s) is left out', $design, $hidden ) );
$check( false !== strpos( $en, 'id="talk-to-us"' ), sprintf( '%s: a section id typed as "Talk To Us!" becomes #talk-to-us', $design ) );

// Back to the demo: the post goes to the trash.
wp_trash_post( $id );
$check( ! $same( $demo, $render() ), sprintf( '%s: the home page shows the demo again after "back to the demo"', $design ) );

$remove();
exit( $failures ? 1 : 0 );
