<?php
/**
 * The One Click Demo Import plugin's panel: registers the packages of demo-import.php and finishes what the plugin
 * starts. The plugin reads content.xml (posts) and customizer.dat (brand); this class then runs the theme's own
 * importer over the same posts, which puts the pictures in the media library, points the pages, listings and brand
 * at them and applies the settings. The result is the same site as Appearance → Import a demo makes.
 *
 * content.xml can also be read by any WordPress importer (Tools → Import): the pictures are then the theme's files.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Content\Model;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Demo packages for the One Click Demo Import plugin.
 */
final class DemoPackages {
	/** The address the packages were written for. */
	const SITE = 'https://your-site.example';

	/** Seconds of work per request; the plugin's own limit is 25. */
	const SECONDS = 18;

	/** @var array<string, string[]> Design id → filter categories. */
	private static $packages = array();

	/**
	 * Hooks.
	 *
	 * @param array<string, string[]> $packages Design id → categories (demo-import.php).
	 */
	public static function boot( array $packages ): void {
		self::$packages = $packages;
		add_filter( 'ocdi/import_files', array( self::class, 'register' ) );
		add_action( 'ocdi/before_content_import', array( self::class, 'before' ) );
		// Before the plugin's own widget step, so that a new request can continue the pictures.
		add_action( 'ocdi/after_content_import_execution', array( self::class, 'complete' ), 5, 3 );
		add_action( 'ocdi/after_import', array( self::class, 'finish' ) );

		add_filter( 'wxr_importer.pre_process.post', array( self::class, 'skip_existing_page' ), 5, 2 );
		add_filter( 'wxr_importer.pre_process.post_meta', array( self::class, 'local_meta' ) );
		add_filter( 'wp_import_post_meta', array( self::class, 'local_metas' ) );
		add_action( 'import_end', array( self::class, 'link_units' ) );
	}

	/**
	 * The plugin's list of demos.
	 *
	 * @param mixed $files Demos registered so far.
	 * @return array
	 */
	public static function register( $files ): array {
		$files = is_array( $files ) ? $files : array();
		$lang  = 0 === strpos( get_user_locale(), 'ar' ) ? 'ar' : 'en';
		foreach ( self::$packages as $design => $categories ) {
			$folder = DEALSTATE_DIST . '/designs/' . $design . '/demo-import/';
			if ( ! in_array( $design, Theme::designs(), true ) || ! is_file( $folder . 'content.xml' ) ) {
				continue;
			}
			$manifest = Settings::manifest( $design );
			$files[]  = array(
				'dealstate_design'             => $design,
				'import_file_name'             => (string) ( $manifest['name'][ $lang ] ?? $design ),
				'categories'                   => $categories,
				'local_import_file'            => $folder . 'content.xml',
				'local_import_customizer_file' => $folder . 'customizer.dat',
				'import_preview_image_url'     => get_theme_file_uri( 'dist/designs/' . $design . '/preview.jpg' ),
				'import_notice'                => 'ar' === $lang
					? 'يستبدل الاستيراد التصميم وإعدادات الهوية وصفحات هذا التصميم وعقارات ومشاريع أي استيراد سابق، وتبقى عقاراتك ومشاريعك الخاصة.'
					: 'Importing replaces the design, the brand settings and this design\'s pages, and the listings and projects of an earlier import. Your own listings and projects are kept.',
			);
		}
		return $files;
	}

	/**
	 * The design of a registered demo, "" for any other demo.
	 *
	 * @param mixed $selected The plugin's entry.
	 * @return string
	 */
	private static function design( $selected ): string {
		$design = is_array( $selected ) ? (string) ( $selected['dealstate_design'] ?? '' ) : '';
		return isset( self::$packages[ $design ] ) ? $design : '';
	}

	/**
	 * Before content.xml: the listings and projects of an earlier demo go.
	 *
	 * @param mixed $selected The plugin's entry.
	 */
	public static function before( $selected ): void {
		if ( '' !== self::design( $selected ) ) {
			delete_option( Importer::STATE );
			Importer::remove_demo_content();
		}
	}

	/**
	 * After content.xml: pictures, content and pages, in as many requests as it takes.
	 *
	 * @param mixed $selected_files The files in use.
	 * @param mixed $demos          The plugin's demos.
	 * @param mixed $index          The chosen one.
	 */
	public static function complete( $selected_files, $demos, $index ): void {
		$design = self::design( $demos[ $index ] ?? null );
		if ( '' === $design ) {
			return;
		}
		$began = microtime( true );
		$state = get_option( Importer::STATE );
		if ( ! is_array( $state ) || ( $state['design'] ?? '' ) !== $design ) {
			self::link_units();
			Importer::start( $design, true );
			$state = get_option( Importer::STATE );
		}
		while ( is_array( $state ) && 'settings' !== $state['step'] ) {
			Importer::step();
			$state = get_option( Importer::STATE );
			if ( microtime( true ) - $began > self::SECONDS && self::later() ) {
				wp_send_json( array( 'status' => 'newAJAX' ) );
			}
		}
	}

	/**
	 * Keeps the plugin's state for one more request.
	 *
	 * @return bool False when this version of the plugin cannot: the work then goes on in this request.
	 */
	private static function later(): bool {
		$plugin = '\OCDI\OneClickDemoImport';
		$helper = '\OCDI\Helpers';
		if ( ! wp_doing_ajax() || ! is_callable( array( $plugin, 'get_instance' ) ) || ! is_callable( array( $helper, 'set_ocdi_import_data_transient' ) ) ) {
			return false;
		}
		$helper::set_ocdi_import_data_transient( $plugin::get_instance()->get_current_importer_data() );
		return true;
	}

	/**
	 * After customizer.dat: the settings again, now with the logos and pictures from the library.
	 *
	 * @param mixed $selected The plugin's entry.
	 */
	public static function finish( $selected ): void {
		$design = self::design( $selected );
		$state  = get_option( Importer::STATE );
		if ( '' === $design || ! is_array( $state ) || ( $state['design'] ?? '' ) !== $design ) {
			return;
		}
		do {
			$progress = Importer::step();
		} while ( ! $progress['done'] );
	}

	/**
	 * A site page of content.xml that this site already has is reset by the importer, not added twice.
	 *
	 * @param mixed $data Post.
	 * @param mixed $meta Its meta rows.
	 * @return mixed
	 */
	public static function skip_existing_page( $data, $meta = array() ) {
		if ( ! is_array( $data ) || Pages::TYPE !== ( $data['post_type'] ?? '' ) ) {
			return $data;
		}
		$values = array_column( (array) $meta, 'value', 'key' );
		$design = (string) ( $values[ Pages::META_DESIGN ] ?? '' );
		$key    = (string) ( $values[ Pages::META_KEY ] ?? '' );
		return isset( self::$packages[ $design ] ) && Pages::find( $design, $key ) ? array() : $data;
	}

	/**
	 * A meta row of content.xml with this site's theme address in place of the package's.
	 *
	 * @param mixed $row {key, value}.
	 * @return mixed
	 */
	public static function local_meta( $row ) {
		if ( is_array( $row ) && '_elementor_data' === ( $row['key'] ?? '' ) && is_string( $row['value'] ?? null ) ) {
			$row['value'] = str_replace( self::SITE . '/wp-content/themes/dealstate-theme/', get_theme_file_uri( '/' ), $row['value'] );
		}
		return $row;
	}

	/**
	 * The same for the WordPress Importer, which passes all rows at once.
	 *
	 * @param mixed $rows Meta rows.
	 * @return mixed
	 */
	public static function local_metas( $rows ) {
		return is_array( $rows ) ? array_map( array( self::class, 'local_meta' ), $rows ) : $rows;
	}

	/** Units of content.xml name their project; they get its post id here, which differs from site to site. */
	public static function link_units(): void {
		foreach ( array_keys( self::$packages ) as $design ) {
			$projects = array();
			foreach ( self::items( Model::PROJECT, $design ) as $id => $item ) {
				$projects[ substr( $item, strlen( $design . ':' . Model::PROJECT . ':' ) ) ] = $id;
			}
			if ( ! $projects ) {
				continue;
			}
			foreach ( self::items( Model::PROPERTY, $design ) as $id => $item ) {
				$parts = explode( '/', substr( $item, strlen( $design . ':' . Model::PROPERTY . ':' ) ) );
				if ( 2 === count( $parts ) && isset( $projects[ $parts[0] ] ) ) {
					update_post_meta( $id, Model::UNIT_OF, $projects[ $parts[0] ] );
				}
			}
		}
	}

	/**
	 * A design's posts from content.xml.
	 *
	 * @param string $type   Post type.
	 * @param string $design Design id.
	 * @return array<int, string> Post id → item.
	 */
	private static function items( string $type, string $design ): array {
		$ids = get_posts(
			array(
				'post_type'        => $type,
				'post_status'      => 'any',
				'posts_per_page'   => -1,
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'suppress_filters' => true,
				'meta_key'         => Importer::META_ITEM, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
				'meta_value'       => $design . ':', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_value
				'meta_compare'     => 'LIKE',
			)
		);
		$out = array();
		foreach ( $ids as $id ) {
			$item = (string) get_post_meta( (int) $id, Importer::META_ITEM, true );
			if ( 0 === strpos( $item, $design . ':' ) ) {
				$out[ (int) $id ] = $item;
			}
		}
		return $out;
	}
}
