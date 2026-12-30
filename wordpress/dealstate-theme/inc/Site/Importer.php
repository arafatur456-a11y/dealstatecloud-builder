<?php
/**
 * Demo import: makes a site the chosen design's demo in one go, in steps short enough for any host:
 *
 * 1. media    the demo's images and files become library attachments (each file once per design: imported again,
 *             the attachment is reused);
 * 2. content  its projects (with their units), listings and agents, saved through the content store with the media
 *             references pointing at the attachments;
 * 3. pages    its pages as site page posts (dsb_page) with their sections and Elementor layout, editable at once;
 * 4. settings the design, languages, digits and the brand (names, logos, contact, profile, SEO) as the demo has
 *             them; colour and font changes for this design are cleared.
 *
 * Listings, projects and agents of an earlier import (any design) are removed first; the site's own are kept. The site's
 * pages of this design are reset to the demo; other designs' pages are kept. The header menu follows the pages,
 * as on a static site.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Content\Model;
use DealState\Content\Store;
use DealState\Editor\Document;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Imports a design's demo.
 */
final class Importer {
	/** The import under way: {design, step, refs (left to import), map (ref → attachment id), total}. */
	const STATE = 'dealstate_import';

	/** On imported listings, projects and units: the design they came from. */
	const META_DEMO = '_dsb_demo';

	/** On imported attachments: "<design>:<ref>". */
	const META_MEDIA = '_dsb_demo_media';

	/** On posts that came from a demo package's content.xml (DemoPackages): which of the demo's items they are. */
	const META_ITEM = '_dsb_demo_item';

	const STEPS = array( 'media', 'content', 'pages', 'settings' );

	/** Files per media step. */
	const MEDIA_BATCH = 20;

	const MIMES = array(
		'svg'      => 'image/svg+xml',
		'jpg|jpeg' => 'image/jpeg',
		'png'      => 'image/png',
		'webp'     => 'image/webp',
		'gif'      => 'image/gif',
		'avif'     => 'image/avif',
		'pdf'      => 'application/pdf',
	);

	/**
	 * Every media reference in a value ("media/…" strings), in order of appearance, without repeats.
	 *
	 * @param mixed $value Value.
	 * @param array $out   Found so far.
	 * @return string[]
	 */
	public static function refs( $value, array $out = array() ): array {
		if ( is_string( $value ) ) {
			if ( preg_match( '~^media/[^\s?#]+$~', $value ) && false === strpos( $value, '..' ) && ! in_array( $value, $out, true ) ) {
				$out[] = $value;
			}
		} elseif ( is_array( $value ) ) {
			foreach ( $value as $item ) {
				$out = self::refs( $item, $out );
			}
		}
		return $out;
	}

	/**
	 * A value with its media references replaced by library references ("wp:<id>").
	 *
	 * @param mixed $value Value.
	 * @param array $map   Ref → attachment id.
	 * @return mixed
	 */
	public static function rewrite( $value, array $map ) {
		if ( is_string( $value ) ) {
			return isset( $map[ $value ] ) ? 'wp:' . (int) $map[ $value ] : $value;
		}
		if ( is_array( $value ) ) {
			foreach ( $value as $key => $item ) {
				$value[ $key ] = self::rewrite( $item, $map );
			}
		}
		return $value;
	}

	/**
	 * The demo's file for a reference, or "" when the design has none.
	 *
	 * @param string $design Design id.
	 * @param string $ref    "media/…".
	 * @return string
	 */
	private static function file( string $design, string $ref ): string {
		$file = DEALSTATE_DIST . '/designs/' . $design . '/demo/' . $ref;
		return false === strpos( $ref, '..' ) && is_file( $file ) ? $file : '';
	}

	/**
	 * Starts an import: checks the design, removes the earlier demo content and lists the media.
	 *
	 * @param string $design Design id.
	 * @param bool   $keep   Whether this design's posts are already here from its content.xml (DemoPackages): they
	 *                       are then completed in place.
	 * @return array Progress (see step()).
	 * @throws \InvalidArgumentException For an unknown design.
	 */
	public static function start( string $design, bool $keep = false ): array {
		if ( ! in_array( $design, Theme::designs(), true ) ) {
			throw new \InvalidArgumentException( "Unknown design $design" ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- plain text: shown with textContent in the importer and by WP-CLI, never as HTML.
		}
		if ( ! $keep ) {
			self::remove_demo_content();
		}
		$demo = Settings::demo( $design );
		$refs = array_values(
			array_filter(
				self::refs( $demo ),
				static function ( $ref ) use ( $design ) {
					return '' !== self::file( $design, $ref );
				}
			)
		);
		$state = array(
			'design' => $design,
			'step'   => 'media',
			'refs'   => $refs,
			'map'    => array(),
			'total'  => count( $refs ),
		);
		update_option( self::STATE, $state, false );
		return self::progress( $state );
	}

	/**
	 * What the import has done: {design, step (the next one, or "done"), done, media: [imported, total]}.
	 *
	 * @param array $state State.
	 * @return array
	 */
	private static function progress( array $state ): array {
		$steps = array_merge( self::STEPS, array( 'done' ) );
		return array(
			'design'  => $state['design'],
			'step'    => $state['step'],
			'done'    => 'done' === $state['step'],
			'percent' => (int) round( 100 * ( array_search( $state['step'], $steps, true ) + ( 'media' === $state['step'] && $state['total'] ? 1 - count( $state['refs'] ) / $state['total'] : 0 ) ) / count( self::STEPS ) ),
			'media'   => array( $state['total'] - count( $state['refs'] ), $state['total'] ),
		);
	}

	/**
	 * Runs the next part of the import under way.
	 *
	 * @return array Progress.
	 * @throws \RuntimeException When no import is under way or a step fails.
	 */
	public static function step(): array {
		$state = get_option( self::STATE );
		if ( ! is_array( $state ) || empty( $state['design'] ) ) {
			throw new \RuntimeException( 'No import is under way.' );
		}
		$design = (string) $state['design'];
		switch ( $state['step'] ) {
			case 'media':
				foreach ( array_splice( $state['refs'], 0, self::MEDIA_BATCH ) as $ref ) {
					$state['map'][ $ref ] = self::attach( $design, $ref );
				}
				if ( ! $state['refs'] ) {
					$state['step'] = 'content';
				}
				break;
			case 'content':
				self::content( $design, $state['map'] );
				$state['step'] = 'pages';
				break;
			case 'pages':
				self::pages( $design, $state['map'] );
				$state['step'] = 'settings';
				break;
			case 'settings':
				self::settings( $design, $state['map'] );
				$state['step'] = 'done';
				break;
		}
		if ( 'done' === $state['step'] ) {
			delete_option( self::STATE );
			do_action( 'dealstate_demo_imported', $design, $state['map'] );
		} else {
			update_option( self::STATE, $state, false );
		}
		return self::progress( $state );
	}

	/**
	 * The whole import at once (WP-CLI and tests).
	 *
	 * @param string $design Design id.
	 * @return array Ref → attachment id.
	 */
	public static function run( string $design ): array {
		self::start( $design );
		$map = array();
		add_action(
			'dealstate_demo_imported',
			static function ( $d, $m ) use ( &$map ) {
				$map = $m;
			},
			10,
			2
		);
		do {
			$progress = self::step();
		} while ( ! $progress['done'] );
		return $map;
	}

	/**
	 * A demo file as a library attachment (the one imported before, if any).
	 *
	 * @param string $design Design id.
	 * @param string $ref    "media/…".
	 * @return int Attachment id.
	 * @throws \RuntimeException When the file cannot be stored.
	 */
	private static function attach( string $design, string $ref ): int {
		$key      = $design . ':' . $ref;
		$existing = get_posts(
			array(
				'post_type'        => 'attachment',
				'post_status'      => 'inherit',
				'posts_per_page'   => 1,
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'suppress_filters' => true,
				'meta_key'         => self::META_MEDIA, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
				'meta_value'       => $key, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_value
			)
		);
		if ( $existing && get_attached_file( (int) $existing[0] ) && is_file( (string) get_attached_file( (int) $existing[0] ) ) ) {
			return (int) $existing[0];
		}
		$source = self::file( $design, $ref );
		$type   = wp_check_filetype( basename( $ref ), self::MIMES );
		$upload = wp_upload_dir();
		if ( '' === $source || ! $type['type'] || ! empty( $upload['error'] ) ) {
			throw new \RuntimeException( "Cannot import $ref: " . ( $upload['error'] ? $upload['error'] : 'unknown file type' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- plain text: shown with textContent in the importer and by WP-CLI, never as HTML.
		}
		// The theme's own files, copied as they are (WordPress's upload checks refuse SVG, which the demos use).
		wp_mkdir_p( $upload['path'] );
		$name = wp_unique_filename( $upload['path'], sanitize_file_name( $design . '-' . basename( $ref ) ) );
		$path = $upload['path'] . '/' . $name;
		if ( ! copy( $source, $path ) ) {
			throw new \RuntimeException( "Cannot copy $ref to the uploads folder" ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- plain text: shown with textContent in the importer and by WP-CLI, never as HTML.
		}
		$id = wp_insert_attachment(
			array(
				'post_mime_type' => $type['type'],
				'post_title'     => preg_replace( '/\.[^.]+$/', '', basename( $ref ) ),
				'post_status'    => 'inherit',
				'guid'           => $upload['url'] . '/' . $name,
			),
			$path,
			0,
			true
		);
		if ( is_wp_error( $id ) ) {
			throw new \RuntimeException( "Cannot import $ref: " . $id->get_error_message() ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- plain text: shown with textContent in the importer and by WP-CLI, never as HTML.
		}
		$meta = array( 'file' => _wp_relative_upload_path( $path ) );
		if ( in_array( $type['type'], array( 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif' ), true ) ) {
			require_once ABSPATH . 'wp-admin/includes/image.php';
			$meta = wp_generate_attachment_metadata( $id, $path );
		} elseif ( 'image/svg+xml' === $type['type'] ) {
			$svg = (string) file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			if ( preg_match( '/viewBox="[\d.\-]+[\s,]+[\d.\-]+[\s,]+([\d.]+)[\s,]+([\d.]+)"/', $svg, $m ) ) {
				$meta += array(
					'width'  => (int) round( (float) $m[1] ),
					'height' => (int) round( (float) $m[2] ),
				);
			}
		}
		wp_update_attachment_metadata( $id, $meta );
		update_post_meta( $id, self::META_MEDIA, $key );
		return (int) $id;
	}

	/**
	 * The post an item of the demo already has, from the design's content.xml (0 in every other import).
	 *
	 * @param string $design Design id.
	 * @param string $type   Post type.
	 * @param array  $item   Listing, project, agent…
	 * @return int Post id or 0.
	 */
	private static function imported( string $design, string $type, array $item ): int {
		$found = get_posts(
			array(
				'post_type'        => $type,
				'post_status'      => 'any',
				'posts_per_page'   => 1,
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'suppress_filters' => true,
				'meta_key'         => self::META_ITEM, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
				'meta_value'       => $design . ':' . $type . ':' . ( $item['slug'] ?? '' ), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_value
			)
		);
		return $found ? (int) $found[0] : 0;
	}

	/**
	 * The demo's projects (with units), listings and agents.
	 *
	 * @param string $design Design id.
	 * @param array  $map    Ref → attachment id.
	 */
	private static function content( string $design, array $map ): void {
		$content = self::rewrite( Settings::demo( $design )['content'], $map );
		foreach ( $content['projects'] as $i => $project ) {
			$id = Store::save_project( $project + array( '_order' => $i ), self::imported( $design, Model::PROJECT, $project ) );
			update_post_meta( $id, self::META_DEMO, $design );
			foreach ( Store::unit_posts( $id ) as $unit ) {
				update_post_meta( $unit->ID, self::META_DEMO, $design );
			}
		}
		foreach ( $content['properties'] as $i => $property ) {
			update_post_meta( Store::save_property( $property + array( '_order' => $i ), self::imported( $design, Model::PROPERTY, $property ) ), self::META_DEMO, $design );
		}
		foreach ( $content['agents'] ?? array() as $i => $agent ) {
			update_post_meta( Store::save_agent( $agent + array( '_order' => $i ), self::imported( $design, Model::AGENT, $agent ) ), self::META_DEMO, $design );
		}
		foreach ( $content['countries'] ?? array() as $i => $country ) {
			update_post_meta( Store::save_country( $country + array( '_order' => $i ), self::imported( $design, Model::COUNTRY, $country ) ), self::META_DEMO, $design );
		}
		foreach ( Model::ENTRIES as $type => $spec ) {
			foreach ( $content[ $spec['collection'] ] ?? array() as $i => $entry ) {
				update_post_meta( Store::save_entry( $type, $entry + array( '_order' => $i ), self::imported( $design, $type, $entry ) ), self::META_DEMO, $design );
			}
		}
	}

	/**
	 * The demo's pages as site page posts, this design's existing ones reset to the demo.
	 *
	 * @param string $design Design id.
	 * @param array  $map    Ref → attachment id.
	 */
	private static function pages( string $design, array $map ): void {
		foreach ( Settings::demo( $design )['config']['pages'] as $key => $page ) {
			$sections = Pages::clean( (array) self::rewrite( $page['sections'], $map ) );
			$id       = Pages::find( $design, (string) $key );
			if ( ! $id ) {
				Pages::create( $design, (string) $key, $sections );
				continue;
			}
			if ( 'publish' !== get_post_status( $id ) ) {
				wp_update_post(
					array(
						'ID'          => $id,
						'post_status' => 'publish',
					)
				);
			}
			Pages::store( $id, $sections );
			Document::write_layout( $id, $design, $sections );
		}
	}

	/**
	 * The demo's settings: design, languages, digits and brand.
	 *
	 * @param string $design Design id.
	 * @param array  $map    Ref → attachment id.
	 */
	private static function settings( string $design, array $map ): void {
		$config = Settings::demo( $design )['config'];
		$langs  = $config['site']['languages'];
		set_theme_mod( Settings::DESIGN, $design );
		set_theme_mod( Settings::LANGUAGE, 'en' === $langs['default'] ? 'en' : 'ar' );
		set_theme_mod( Settings::LANGUAGES, count( (array) $langs['enabled'] ) > 1 ? 'both' : 'main' );
		set_theme_mod( Settings::DIGITS, 'arab' === ( $langs['digits'] ?? 'latn' ) ? 'arab' : 'latn' );

		$brand = (array) get_theme_mod( Settings::MOD, array() );
		foreach ( array_keys( $brand ) as $key ) {
			if ( 0 === strpos( (string) $key, "color__{$design}__" ) || 0 === strpos( (string) $key, "font__{$design}__" ) ) {
				unset( $brand[ $key ] );
			}
		}
		foreach ( Settings::fields() as $key => $field ) {
			$value = Settings::get( $config, $field[2] );
			if ( 'image' === $field[1] ) {
				$brand[ $key ] = is_string( $value ) && isset( $map[ $value ] ) ? (int) $map[ $value ] : 0;
			} else {
				$brand[ $key ] = is_scalar( $value ) ? (string) $value : '';
			}
		}
		set_theme_mod( Settings::MOD, $brand );
		$name = (string) ( $config['brand']['name'][ $langs['default'] ] ?? '' );
		if ( '' !== $name ) {
			update_option( 'blogname', $name );
		}
		$tagline = (string) ( $config['brand']['tagline'][ $langs['default'] ] ?? '' );
		update_option( 'blogdescription', $tagline );
	}

	/**
	 * Removes the listings, projects, units, agents, countries, destinations and insights of earlier imports (the site's own are kept). The demo's media
	 * stay in the library, so a later import reuses them.
	 *
	 * @return int Posts removed.
	 */
	public static function remove_demo_content(): int {
		$ids = get_posts(
			array(
				'post_type'        => array( Model::PROJECT, Model::PROPERTY, Model::AGENT, Model::COUNTRY, Model::DESTINATION, Model::INSIGHT ),
				'post_status'      => 'any',
				'posts_per_page'   => -1,
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'suppress_filters' => true,
				'meta_key'         => self::META_DEMO, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
			)
		);
		foreach ( $ids as $id ) {
			wp_delete_post( (int) $id, true );
		}
		return count( $ids );
	}

	/**
	 * How many listings, projects and agents of a demo the site has.
	 *
	 * @return int
	 */
	public static function demo_posts(): int {
		return count(
			get_posts(
				array(
					'post_type'        => array( Model::PROJECT, Model::PROPERTY, Model::AGENT, Model::COUNTRY, Model::DESTINATION, Model::INSIGHT ),
					'post_status'      => 'any',
					'posts_per_page'   => -1,
					'fields'           => 'ids',
					'no_found_rows'    => true,
					'suppress_filters' => true,
					'meta_key'         => self::META_DEMO, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
				)
			)
		);
	}
}
