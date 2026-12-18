<?php
/**
 * Theme setup: supports, assets, the design in use and the livix-saas requirement.
 *
 * @package DealState
 */

namespace DealState;

defined( 'ABSPATH' ) || exit;

/**
 * Hooks and the per-request page state the templates read.
 */
final class Theme {
	/** The design used until one is chosen (W3 adds the choice to the Customizer). */
	const DEFAULT_DESIGN = 'dev-skyline';

	/** @var array<string, mixed>|null The demo home page's views for the current design, by language. */
	private static $demo = null;

	/**
	 * Registers the theme's hooks.
	 */
	public static function boot(): void {
		add_action( 'after_setup_theme', array( self::class, 'setup' ) );
		add_action( 'wp_enqueue_scripts', array( self::class, 'assets' ) );
		add_action( 'wp_head', array( self::class, 'js_class' ), 0 );
		add_action( 'admin_notices', array( self::class, 'plugin_notice' ) );
	}

	/**
	 * Theme supports.
	 */
	public static function setup(): void {
		load_theme_textdomain( 'dealstate', DEALSTATE_DIR . '/languages' );
		add_theme_support( 'title-tag' );
		add_theme_support( 'post-thumbnails' );
		add_theme_support( 'custom-logo' );
		add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script' ) );
	}

	/**
	 * The design this site uses.
	 *
	 * @return string Design id.
	 */
	public static function design(): string {
		$design = (string) get_theme_mod( 'dealstate_design', self::DEFAULT_DESIGN );
		return in_array( $design, self::designs(), true ) ? $design : self::DEFAULT_DESIGN;
	}

	/**
	 * The ids of the designs in dist/.
	 *
	 * @return string[]
	 */
	public static function designs(): array {
		static $ids = null;
		if ( null === $ids ) {
			$list = json_decode( (string) file_get_contents( DEALSTATE_DIST . '/designs.json' ), true );
			$ids  = array_column( is_array( $list ) ? $list : array(), 'id' );
		}
		return $ids;
	}

	/**
	 * The page's language. Until W3 adds /en/ and /ar/ addresses, ?lang=ar picks Arabic.
	 *
	 * @return string "en" or "ar".
	 */
	public static function lang(): string {
		// Read-only choice of language for display; no state changes, so no nonce.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return isset( $_GET['lang'] ) && 'ar' === $_GET['lang'] ? 'ar' : 'en';
	}

	/**
	 * The current design's templates.
	 *
	 * @return Templates
	 */
	public static function templates(): Templates {
		return Templates::design( self::design(), DEALSTATE_DIST );
	}

	/**
	 * The demo home page (layout view and section views) in the page's language, with demo media served from
	 * the theme. W1–W3 replace this with views built from the site's own content.
	 *
	 * @return \stdClass|null
	 */
	public static function demo(): ?\stdClass {
		if ( null === self::$demo ) {
			$design = self::design();
			$file   = DEALSTATE_DIST . '/designs/' . $design . '/demo/home.json';
			$base   = get_theme_file_uri( 'dist/designs/' . $design . '/demo/' );
			$map    = static function ( string $value ) use ( $base ): string {
				return 0 === strpos( $value, '/media/' ) ? $base . substr( $value, 1 ) : $value;
			};
			self::$demo = is_readable( $file )
				? (array) Templates::view_from_json( (string) file_get_contents( $file ), $map )
				: array();
		}
		return self::$demo[ self::lang() ] ?? null;
	}

	/**
	 * Styles and the browser runtime: the same files as a static site.
	 */
	public static function assets(): void {
		$design = self::design();
		wp_enqueue_style( 'dealstate-fonts', get_theme_file_uri( 'dist/fonts.css' ), array(), DEALSTATE_VERSION );
		wp_enqueue_style(
			'dealstate-site',
			get_theme_file_uri( 'dist/designs/' . $design . '/site.css' ),
			array( 'dealstate-fonts' ),
			(string) filemtime( DEALSTATE_DIST . '/designs/' . $design . '/site.css' )
		);
		$demo = self::demo();
		if ( $demo && isset( $demo->layout->page->tokensCss ) ) {
			// Built by the renderer from colour values and font names the schema restricts; no markup can reach it.
			wp_add_inline_style( 'dealstate-site', (string) $demo->layout->page->tokensCss );
		}
		wp_enqueue_script(
			'dealstate-runtime',
			get_theme_file_uri( 'dist/js/dsb.js' ),
			array(),
			(string) filemtime( DEALSTATE_DIST . '/js/dsb.js' ),
			array( 'strategy' => 'defer' )
		);
	}

	/**
	 * Swaps "no-js" for "js" before the page paints, as the static sites do.
	 */
	public static function js_class(): void {
		wp_print_inline_script_tag( "document.documentElement.classList.replace('no-js','js')" );
	}

	/**
	 * The theme needs livix-saas: it stores properties and leads where the plugin sends them to the ERP.
	 */
	public static function plugin_notice(): void {
		if ( defined( 'LIVIX_SAAS_VERSION' ) || ! current_user_can( 'activate_plugins' ) ) {
			return;
		}
		echo '<div class="notice notice-warning"><p>' . esc_html__( 'DealState needs the livix-saas plugin, which connects this site to the ERP. Install and activate it, then link the site from its "Link this site" screen.', 'dealstate' ) . '</p></div>';
	}
}
