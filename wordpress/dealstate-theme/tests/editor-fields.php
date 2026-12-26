<?php
/**
 * Every section of every demo, as Elementor settings and back (inc/Editor/Fields.php):
 *
 * 1. section data → settings → section data gives the same data, with the manifest's defaults under it as the
 *    renderer has them (and the defaults alone do too);
 * 2. the section renders the same HTML from the data that came back, in both languages;
 * 3. with every field emptied in the editor, none of the defaults shows through;
 * 4. every setting has an editor control, so every field can be edited.
 *
 *   php wordpress/dealstate-theme/tests/editor-fields.php
 *
 * @package DealState
 */

define( 'DEALSTATE_CLI', true );

$theme = dirname( __DIR__ );
require $theme . '/vendor/autoload.php';
require $theme . '/inc/autoload.php';

use DealState\Editor\Fields;
use DealState\Render\Site;
use DealState\Templates;

/**
 * Data in a comparable form: a toggle that is off, a ref that shows everything and an empty text are the same
 * as none (the renderer shows them alike).
 *
 * @param array $fields Definitions.
 * @param array $data   Data.
 * @return string
 */
function dealstate_normal( array $fields, array $data ): string {
	$clean = static function ( array $fields, array $data ) use ( &$clean ): array {
		$out = array();
		foreach ( $fields as $key => $field ) {
			if ( ! array_key_exists( $key, $data ) ) {
				continue;
			}
			$value = $data[ $key ];
			if ( null === $value || array() === $value ) {
				continue;
			}
			if ( 'toggle' === $field['kind'] && false === $value ) {
				continue;
			}
			if ( 'ref' === $field['kind'] && array() === (array) $value ) {
				continue;
			}
			// An empty text renders as no text.
			if ( in_array( $field['kind'], array( 'text', 'richtext' ), true ) && ( '' === $value || ( is_array( $value ) && '' === ( $value['en'] ?? '' ) && '' === ( $value['ar'] ?? '' ) ) ) ) {
				continue;
			}
			if ( 'list' === $field['kind'] ) {
				$value = array_map(
					static function ( $item ) use ( $clean, $field ) {
						return (object) $clean( $field['item'], (array) $item );
					},
					$value
				);
			}
			$out[ $key ] = $value;
		}
		return $out;
	};
	return (string) json_encode( $clean( $fields, $data ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
}

/**
 * Setting names a control edits (list controls also give their rows' names, as "list.inner").
 *
 * @param array[] $controls Controls.
 * @param string  $prefix   Prefix.
 * @return string[]
 */
function dealstate_control_names( array $controls, string $prefix = '' ): array {
	$names = array();
	foreach ( $controls as $control ) {
		$names[] = $prefix . $control['name'];
		if ( 'list' === $control['kind'] ) {
			$names = array_merge( $names, dealstate_control_names( $control['fields'], $prefix . $control['name'] . '.' ) );
		}
	}
	return $names;
}

/**
 * Setting names in settings (rows' names as "list.inner").
 *
 * @param array  $settings Settings.
 * @param string $prefix   Prefix.
 * @return string[]
 */
function dealstate_setting_names( array $settings, string $prefix = '' ): array {
	$names = array();
	foreach ( $settings as $name => $value ) {
		if ( '_id' === $name ) {
			continue;
		}
		$names[] = $prefix . $name;
		if ( is_array( $value ) && isset( $value[0]['_id'] ) ) {
			foreach ( $value as $row ) {
				$names = array_merge( $names, dealstate_setting_names( $row, $prefix . $name . '.' ) );
			}
		}
	}
	return array_values( array_unique( $names ) );
}

$dist     = $theme . '/dist/designs';
$runtime  = json_decode( (string) file_get_contents( $theme . '/dist/runtime-strings.json' ), true );
$rendered = 0;
$failures = 0;
$checked  = 0;
$fields_n = 0;
foreach ( glob( $dist . '/*/manifest.json' ) as $file ) {
	$design   = basename( dirname( $file ) );
	$manifest = json_decode( (string) file_get_contents( $file ), true );
	$demo     = json_decode( (string) file_get_contents( dirname( $file ) . '/demo/site.json' ), true );
	$prefix   = 'https://example.test/wp-content/themes/dealstate-theme/dist/designs/' . $design . '/demo/';
	$out      = static function ( string $ref ) use ( $prefix ): array {
		return array(
			'id'  => '',
			'url' => 0 === strpos( $ref, 'media/' ) ? $prefix . $ref : $ref,
		);
	};
	$in       = static function ( array $image ) use ( $prefix ): string {
		if ( ! empty( $image['id'] ) ) {
			return 'wp:' . (int) $image['id'];
		}
		$url = (string) ( $image['url'] ?? '' );
		return 0 === strpos( $url, $prefix ) ? substr( $url, strlen( $prefix ) ) : $url;
	};
	$choices  = array(
		'forms'      => array_map( 'strval', array_combine( array_keys( $demo['config']['forms'] ?? array() ), array_keys( $demo['config']['forms'] ?? array() ) ) ),
		'properties' => array(),
		'projects'   => array(),
	);
	$defs     = array_column( $manifest['sections'], null, 'type' );
	$site     = new Site( $demo['config'], $demo['content'], $manifest, json_decode( (string) file_get_contents( dirname( $file ) . '/strings.json' ), true ), $runtime, Templates::design( $design, $theme . '/dist' ), array( 'year' => 2026 ) );
	$pages    = array();
	foreach ( $site->pages() as $page ) {
		$pages[ $page['key'] ] = $pages[ $page['key'] ] ?? $page;
	}
	$cases = array();
	foreach ( $manifest['sections'] as $def ) {
		$cases[] = array( $def['type'] . ' (defaults)', $def, (array) $def['defaults'], null, '' );
	}
	foreach ( $demo['config']['pages'] as $page => $conf ) {
		foreach ( $conf['sections'] as $section ) {
			$cases[] = array( $page . '/' . $section['uid'], $defs[ $section['type'] ], (array) $section['data'], $pages[ $page ], $section['uid'] );
		}
	}
	foreach ( $cases as list( $label, $def, $data, $page, $uid ) ) {
		++$checked;
		$fields_n += count( $def['fields'] );
		$defaults  = (array) $def['defaults'];
		$settings  = Fields::settings( $def['fields'], $data, $out, $defaults );
		$back      = Fields::data( $def['fields'], $settings, $in, $defaults );
		// What the renderer uses: the defaults with the data on top.
		$expected = dealstate_normal( $def['fields'], array_merge( $defaults, $data ) );
		$actual   = dealstate_normal( $def['fields'], array_merge( $defaults, $back ) );
		if ( $expected !== $actual ) {
			++$failures;
			$at = strspn( $expected ^ $actual, "\0" );
			printf( "✗ %s %s: differs at %d\n    data: %s\n    back: %s\n", $design, $label, $at, substr( $expected, max( 0, $at - 60 ), 160 ), substr( $actual, max( 0, $at - 60 ), 160 ) );
		}
		// Every field emptied in the editor: no default may show through.
		$cleared = dealstate_normal( $def['fields'], array_merge( $defaults, Fields::data( $def['fields'], Fields::settings( $def['fields'], array(), $out ), $in, $defaults ) ) );
		if ( '[]' !== $cleared ) {
			++$failures;
			printf( "✗ %s %s: emptied fields still give %s\n", $design, $label, $cleared );
		}
		if ( $page ) {
			foreach ( array( 'en', 'ar' ) as $lang ) {
				++$rendered;
				$section = array(
					'uid'  => $uid,
					'type' => $def['type'],
				);
				if ( $site->section_html( $lang, $page, $section + array( 'data' => $data ) ) !== $site->section_html( $lang, $page, $section + array( 'data' => $back ) ) ) {
					++$failures;
					printf( "✗ %s %s (%s): renders differently after the editor\n", $design, $label, $lang );
				}
			}
		}
		$controls = Fields::controls( $def['fields'], Fields::settings( $def['fields'], array(), $out, $defaults ), 'en', $choices );
		$missing  = array_diff( dealstate_setting_names( $settings ), dealstate_control_names( $controls ) );
		if ( $missing ) {
			++$failures;
			printf( "✗ %s %s: no control for %s\n", $design, $label, implode( ', ', $missing ) );
		}
	}
}
printf( "%s %d sections (%d fields) of %d designs: data → editor settings → data unchanged, %d renders (EN/AR) identical, every setting has a control\n", $failures ? '✗' : '✓', $checked, $fields_n, count( glob( $dist . '/*/manifest.json' ) ), $rendered );
exit( $failures ? 1 : 0 );
