<?php
/**
 * A design's demo pages as Elementor template files (Templates → Saved Templates → Import), one JSON per page:
 *
 *   php wordpress/dealstate-theme/tests/elementor-templates.php <design> <folder> [site address]
 *   php wordpress/dealstate-theme/tests/elementor-templates.php <design> <folder> --check
 *
 * The widgets are the theme's own (dsb-<section type>), with the same settings the one-click import writes
 * (inc/Editor/Document.php). Pictures point at the demo files in the theme on the given site; Elementor fetches
 * them on import, so give the address of the site the files are for. --check compares the folder with what would
 * be written and that every file reads back as the demo's sections. Needs the built theme, not WordPress.
 *
 * @package DealState
 */

define( 'DEALSTATE_CLI', true );

$theme = dirname( __DIR__ );
require $theme . '/vendor/autoload.php';
require $theme . '/inc/autoload.php';

use DealState\Editor\Fields;

$design = (string) ( $argv[1] ?? '' );
$folder = rtrim( (string) ( $argv[2] ?? '' ), '/' );
$check  = '--check' === ( $argv[3] ?? '' );
$site   = $check ? 'https://your-site.example' : rtrim( (string) ( $argv[3] ?? 'https://your-site.example' ), '/' );
$source = $theme . '/dist/designs/' . $design;
if ( '' === $folder || ! preg_match( '/^[a-z0-9-]+$/', $design ) || ! is_file( $source . '/manifest.json' ) ) {
	fwrite( STDERR, "usage: elementor-templates.php <design> <folder> [site address | --check]\n" );
	exit( 2 );
}

$manifest = json_decode( (string) file_get_contents( $source . '/manifest.json' ), true );
$demo     = json_decode( (string) file_get_contents( $source . '/demo/site.json' ), true );
$defs     = array_column( $manifest['sections'], null, 'type' );
$base     = $site . '/wp-content/themes/dealstate-theme/dist/designs/' . $design . '/demo/';
$out      = static function ( string $ref ) use ( $base ): array {
	return array(
		'id'  => '',
		'url' => 0 === strpos( $ref, 'media/' ) ? $base . $ref : $ref,
	);
};
$in       = static function ( array $image ) use ( $base ): string {
	$url = (string) ( $image['url'] ?? '' );
	return 0 === strpos( $url, $base ) ? substr( $url, strlen( $base ) ) : $url;
};
$id       = static function ( string $seed ): string {
	return substr( md5( $seed ), 0, 7 );
};

$failures = 0;
$widgets  = 0;
if ( ! $check && ! is_dir( $folder ) ) {
	mkdir( $folder, 0755, true );
}
foreach ( $demo['config']['pages'] as $page => $conf ) {
	$elements = array();
	foreach ( $conf['sections'] as $index => $section ) {
		$def        = $defs[ $section['type'] ];
		$defaults   = (array) $def['defaults'];
		$settings   = Fields::settings( $def['fields'], (array) $section['data'], $out, $defaults );
		$elements[] = array(
			'id'         => $id( $design . $page . $section['uid'] . $index ),
			'elType'     => 'widget',
			'widgetType' => 'dsb-' . $section['type'],
			'settings'   => $settings + array(
				'dsb_uid'     => $section['uid'],
				'dsb_enabled' => false === ( $section['enabled'] ?? true ) ? '' : 'yes',
			),
			'elements'   => array(),
		);
		++$widgets;
		$back = Fields::settings( $def['fields'], Fields::data( $def['fields'], $settings, $in, $defaults ), $out, $defaults );
		if ( dealstate_settings_text( $back ) !== dealstate_settings_text( $settings ) ) {
			++$failures;
			printf( "✗ %s/%s does not read back the same\n", $page, $section['uid'] );
		}
	}
	$json = json_encode(
		array(
			'version'       => '0.4',
			'title'         => $manifest['name']['en'] . ' - ' . $page,
			'type'          => 'page',
			'page_settings' => array(),
			'content'       => array(
				array(
					'id'       => $id( $design . $page . 's' ),
					'elType'   => 'section',
					'isInner'  => false,
					'settings' => array(
						'layout' => 'full_width',
						'gap'    => 'no',
					),
					'elements' => array(
						array(
							'id'       => $id( $design . $page . 'c' ),
							'elType'   => 'column',
							'isInner'  => false,
							'settings' => array( '_column_size' => 100 ),
							'elements' => $elements,
						),
					),
				),
			),
		),
		JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
	) . "\n";
	$file = $folder . '/' . $page . '.json';
	if ( ! $check ) {
		file_put_contents( $file, $json );
	} elseif ( ! is_file( $file ) || json_decode( (string) file_get_contents( $file ), true ) !== json_decode( $json, true ) ) {
		++$failures;
		printf( "✗ %s is out of date: run this script without --check\n", $file );
	}
}
printf( "%s %s: %d pages, %d widgets %s\n", $failures ? '✗' : '✓', $design, count( $demo['config']['pages'] ), $widgets, $check ? 'up to date' : 'written to ' . $folder );
exit( $failures ? 1 : 0 );

/**
 * Settings as text, without the row ids Elementor uses.
 *
 * @param array $settings Settings.
 * @return string
 */
function dealstate_settings_text( array $settings ): string {
	return (string) preg_replace( '/"_id":"[^"]*"/', '"_id":""', (string) json_encode( $settings ) );
}
