<?php
/**
 * A site page's sections ↔ its Elementor layout.
 *
 * @package DealState
 */

namespace DealState\Editor;

use DealState\Content\Store;
use DealState\Site\Pages;
use DealState\Site\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Elementor keeps a page as a tree of elements (`_elementor_data`); a DealState section is one widget,
 * "dsb-<section type>", whose settings are the section's fields (Fields) plus its id ("dsb_uid") and whether it
 * shows ("dsb_enabled"). This class writes that tree for a page's sections (pages made from a demo) and reads the
 * sections back from it when Elementor saves. It needs no Elementor code, so pages can be made before Elementor
 * is installed.
 */
final class Document {
	const PREFIX = 'dsb-';

	/**
	 * The layout for sections: one full-width section and column holding a widget per section.
	 *
	 * @param string  $design   Design id.
	 * @param array[] $sections Sections.
	 * @return array
	 */
	public static function layout( string $design, array $sections ): array {
		$defs    = self::definitions( $design );
		$widgets = array();
		foreach ( $sections as $index => $section ) {
			$def = $defs[ $section['type'] ] ?? null;
			if ( ! $def ) {
				continue;
			}
			$widgets[] = array(
				'id'         => self::element_id( 'w', $section['uid'] . ':' . $index ),
				'elType'     => 'widget',
				'widgetType' => self::PREFIX . $section['type'],
				'settings'   => Fields::settings( $def['fields'], (array) $section['data'], array( self::class, 'image_out' ), (array) $def['defaults'] ) + array(
					'dsb_uid'     => $section['uid'],
					'dsb_enabled' => empty( $section['enabled'] ) ? '' : 'yes',
				),
				'elements'   => array(),
			);
		}
		return array(
			array(
				'id'       => self::element_id( 's', $design ),
				'elType'   => 'section',
				'isInner'  => false,
				'settings' => array(
					'layout' => 'full_width',
					'gap'    => 'no',
				),
				'elements' => array(
					array(
						'id'       => self::element_id( 'c', $design ),
						'elType'   => 'column',
						'isInner'  => false,
						'settings' => array( '_column_size' => 100 ),
						'elements' => $widgets,
					),
				),
			),
		);
	}

	/**
	 * Writes a page's Elementor layout and marks the post as built with Elementor.
	 *
	 * @param int     $id       Post id.
	 * @param string  $design   Design id.
	 * @param array[] $sections Sections.
	 */
	public static function write_layout( int $id, string $design, array $sections ): void {
		update_post_meta( $id, '_elementor_data', wp_slash( (string) wp_json_encode( self::layout( $design, $sections ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) ) );
		update_post_meta( $id, '_elementor_edit_mode', 'builder' );
		update_post_meta( $id, '_elementor_template_type', 'wp-page' );
	}

	/**
	 * The sections in an Elementor layout: every DealState widget, in page order (containers, sections and
	 * columns are walked through; other widgets are not part of the site's pages).
	 *
	 * @param string $design   Design id.
	 * @param array  $elements Elementor elements.
	 * @return array[]
	 */
	public static function sections( string $design, array $elements ): array {
		$defs = self::definitions( $design );
		$out  = array();
		$walk = static function ( array $elements ) use ( &$walk, &$out, $defs ): void {
			foreach ( $elements as $element ) {
				if ( ! is_array( $element ) ) {
					continue;
				}
				$widget = (string) ( $element['widgetType'] ?? '' );
				$type   = 0 === strpos( $widget, self::PREFIX ) ? substr( $widget, strlen( self::PREFIX ) ) : '';
				if ( 'widget' === ( $element['elType'] ?? '' ) && isset( $defs[ $type ] ) ) {
					$out[] = self::section( $defs[ $type ], (array) ( $element['settings'] ?? array() ) );
				}
				if ( ! empty( $element['elements'] ) && is_array( $element['elements'] ) ) {
					$walk( $element['elements'] );
				}
			}
		};
		$walk( $elements );
		return Pages::clean( $out );
	}

	/**
	 * A widget's settings → a section. Elementor leaves out settings equal to their control's default, so those
	 * come from the manifest's defaults (the controls' defaults).
	 *
	 * @param array $def      Section definition.
	 * @param array $settings Saved settings.
	 * @return array
	 */
	public static function section( array $def, array $settings ): array {
		$defaults = (array) $def['defaults'];
		$settings = array_merge( Fields::settings( $def['fields'], array(), array( self::class, 'image_out' ), $defaults ), $settings );
		return array(
			'uid'     => (string) ( $settings['dsb_uid'] ?? '' ),
			'type'    => $def['type'],
			'enabled' => 'yes' === ( $settings['dsb_enabled'] ?? 'yes' ),
			'data'    => Fields::data( $def['fields'], $settings, array( self::class, 'image_in' ), $defaults ),
		);
	}

	/**
	 * A design's section definitions by type.
	 *
	 * @param string $design Design id.
	 * @return array<string, array>
	 */
	public static function definitions( string $design ): array {
		return array_column( Settings::manifest( $design )['sections'] ?? array(), null, 'type' );
	}

	/**
	 * Media reference → Elementor's media value.
	 *
	 * @param string $ref "wp:<id>", "media/…" or an https address.
	 * @return array{id: int|string, url: string}
	 */
	public static function image_out( string $ref ): array {
		if ( preg_match( '/^wp:(\d+)$/', $ref, $m ) ) {
			return array(
				'id'  => (int) $m[1],
				'url' => (string) wp_get_attachment_url( (int) $m[1] ),
			);
		}
		return array(
			'id'  => '',
			'url' => Settings::media_url( $ref ),
		);
	}

	/**
	 * Elementor's media value → media reference: a library image, a file of a design's demo, or an https
	 * address; anything else is no image.
	 *
	 * @param array $image {id, url}.
	 * @return string
	 */
	public static function image_in( array $image ): string {
		$id = (int) ( $image['id'] ?? 0 );
		if ( $id > 0 && wp_attachment_is_image( $id ) ) {
			return 'wp:' . $id;
		}
		$url  = (string) ( $image['url'] ?? '' );
		$demo = get_theme_file_uri( 'dist/designs/' );
		if ( 0 === strpos( $url, $demo ) && preg_match( '#^[a-z0-9-]+/demo/(media/[A-Za-z0-9._\-/]+\.[A-Za-z0-9]{2,5})$#', substr( $url, strlen( $demo ) ), $m ) && false === strpos( $m[1], '..' ) ) {
			return $m[1];
		}
		return preg_match( '#^https://[^\s"<>]+$#', $url ) && strlen( $url ) <= 2000 ? $url : '';
	}

	/**
	 * What ref and form fields can choose: the site's forms, properties and projects.
	 *
	 * @param string $ui Editor language.
	 * @return array{forms: array<string,string>, properties: array<string,string>, projects: array<string,string>}
	 */
	public static function choices( string $ui ): array {
		$config  = Settings::config();
		$content = Store::site_content();
		$forms   = array();
		foreach ( (array) ( $config['forms'] ?? array() ) as $id => $form ) {
			$forms[ (string) $id ] = Fields::label( $form['title'] ?? $id, $ui );
		}
		$items = static function ( array $list, string $name ) use ( $ui ): array {
			$out = array();
			foreach ( $list as $item ) {
				$out[ (string) $item['slug'] ] = Fields::label( $item[ $name ] ?? $item['slug'], $ui );
			}
			return $out;
		};
		return array(
			'forms'      => $forms,
			'properties' => $items( (array) ( $content['properties'] ?? array() ), 'title' ),
			'projects'   => $items( (array) ( $content['projects'] ?? array() ), 'name' ),
		);
	}

	/**
	 * A stable 7-character element id.
	 *
	 * @param string $kind Kind.
	 * @param string $seed Seed.
	 * @return string
	 */
	private static function element_id( string $kind, string $seed ): string {
		return substr( md5( $kind . ':' . $seed ), 0, 7 );
	}
}
