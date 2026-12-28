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

	/** @var array|null The current page's layout view and sections (see page()). */
	private static $page = null;

	/**
	 * Registers the theme's hooks.
	 */
	public static function boot(): void {
		add_action( 'after_setup_theme', array( self::class, 'setup' ) );
		add_action( 'wp_enqueue_scripts', array( self::class, 'assets' ) );
		add_action( 'wp_head', array( self::class, 'js_class' ), 0 );
		add_action( 'wp_head', array( self::class, 'head' ), 1 );
		add_filter( 'pre_get_document_title', array( self::class, 'title' ) );
		add_filter( 'language_attributes', array( self::class, 'language_attributes' ) );
		add_action( 'wp_enqueue_scripts', array( self::class, 'lean' ), 100 );
		add_action( 'init', array( self::class, 'no_emoji' ) );
		add_action( 'admin_notices', array( self::class, 'plugin_notice' ) );
	}

	/**
	 * Theme supports.
	 */
	public static function setup(): void {
		load_theme_textdomain( 'dealstate', DEALSTATE_DIR . '/languages' );
		add_theme_support( 'title-tag' );
		add_theme_support( 'automatic-feed-links' );
		// No comments on these sites: only the posts feed is linked.
		add_filter( 'feed_links_show_comments_feed', '__return_false' );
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
	 * The page's language (from its address: /en/… or /ar/…).
	 *
	 * @return string "en" or "ar".
	 */
	public static function lang(): string {
		return Site\Router::lang();
	}

	/**
	 * The <html> element's lang and dir on the site's pages: the page's language (/en/ or /ar/), not the admin's.
	 *
	 * @param string $output What WordPress would print.
	 * @return string
	 */
	public static function language_attributes( $output ) {
		if ( is_admin() || ! did_action( 'template_redirect' ) ) {
			return $output;
		}
		return 'lang="' . esc_attr( self::lang() ) . '" dir="' . ( 'ar' === self::lang() ? 'rtl' : 'ltr' ) . '"';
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
	 * The site: its settings (Site\Settings) and its listings and projects (Content\Store), rendered by the PHP
	 * renderer with the chosen design.
	 *
	 * @return Render\Site|null
	 */
	public static function site(): ?Render\Site {
		static $site = null;
		if ( null === $site ) {
			$site = self::build_site() ?? false;
		}
		return $site ? $site : null;
	}

	/**
	 * The site as it is now (site() keeps the first one for the request).
	 *
	 * @return Render\Site|null
	 */
	public static function build_site(): ?Render\Site {
		$design = self::design();
		$dir    = DEALSTATE_DIST . '/designs/' . $design;
		if ( ! is_readable( $dir . '/demo/site.json' ) ) {
			return null;
		}
		$read = static function ( string $file ): array {
			return (array) json_decode( (string) file_get_contents( $file ), true, 512, JSON_THROW_ON_ERROR );
		};
		return new Render\Site(
			Site\Settings::config(),
			Content\Store::site_content(),
			Site\Settings::manifest( $design ),
			$read( $dir . '/strings.json' ),
			$read( DEALSTATE_DIST . '/runtime-strings.json' ),
			self::templates(),
			array(
				'year'     => (int) wp_date( 'Y' ),
				'preload'  => Site\Settings::preload(),
				'media'    => array( Site\Settings::class, 'media_url' ),
				'endpoint' => Leads\Intake::endpoint(),
				'people'   => array( Site\Profiles::class, 'people' ),
			)
		);
	}

	/**
	 * The current page: its layout view (for the header and footer, as a mustache.php view), its layout view
	 * model, its sections' HTML and the design's tokens.
	 *
	 * @return array{layout: mixed, page: array, model: array, sections: string[], tokens: string}|null
	 */
	public static function page(): ?array {
		if ( null === self::$page ) {
			$site    = self::site();
			$request = Site\Router::request();
			if ( ! $site || ! $request || empty( $request['page'] ) ) {
				self::$page = array();
			} else {
				if ( 'site' === $request['kind'] ) {
					// A public search: the filters only choose which listings are shown (Render\Search).
					$site->set_query( Render\Search::query( wp_unslash( $_GET ) ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
				}
				$parts      = $site->page_view( $request['lang'], $request['page'], 'not-found' === $request['kind'] );
				self::$page = array(
					'layout'   => Render\Site::view( $parts['layout'] ),
					'page'     => $parts['layout']['page'],
					'model'    => $parts['layout'],
					'sections' => in_array( $request['kind'], array( 'wp', 'edit' ), true ) ? array() : $parts['sections'],
					'tokens'   => $site->tokens_css(),
				);
			}
		}
		return self::$page ? self::$page : null;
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
		$page = self::page();
		if ( $page ) {
			// Colour values and font names (letters, digits, spaces and hyphens only); no markup can reach it.
			wp_add_inline_style( 'dealstate-site', $page['tokens'] );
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
	 * The page's title, as the static site has it.
	 *
	 * @param string $title WordPress's title.
	 * @return string
	 */
	public static function title( $title ) {
		$page = self::page();
		$kind = Site\Router::request()['kind'] ?? '';
		// WordPress prints a short-circuited title as it is, so it is escaped here (as the static layout does).
		return $page && 'wp' !== $kind ? esc_html( (string) $page['page']['title'] ) : $title;
	}

	/**
	 * Description, canonical and language alternates, Open Graph, theme colour, icon, font preloads and the
	 * organisation's structured data: the static layout's head (packages/templates/_core/partials/layout.mustache).
	 */
	public static function head(): void {
		$page = self::page();
		$kind = Site\Router::request()['kind'] ?? '';
		if ( ! $page || 'wp' === $kind ) {
			return;
		}
		$p   = $page['model']['page'];
		$out = array();
		$out[] = sprintf( '<meta name="description" content="%s">', esc_attr( $p['description'] ) );
		// noindex for the 404 page goes through wp_robots (Site\Router::robots), with WordPress's own directives.
		if ( '' !== $p['canonical'] ) {
			$out[] = sprintf( '<link rel="canonical" href="%s">', esc_url( $p['canonical'] ) );
			foreach ( $p['alternates'] as $alternate ) {
				$out[] = sprintf( '<link rel="alternate" hreflang="%s" href="%s">', esc_attr( $alternate['lang'] ), esc_url( $alternate['href'] ) );
			}
			$out[] = sprintf( '<link rel="alternate" hreflang="x-default" href="%s">', esc_url( $p['xDefault'] ) );
			$out[] = sprintf( '<meta property="og:url" content="%s">', esc_url( $p['canonical'] ) );
		}
		$out[] = '<meta property="og:type" content="website">';
		$out[] = sprintf( '<meta property="og:title" content="%s">', esc_attr( $p['title'] ) );
		$out[] = sprintf( '<meta property="og:description" content="%s">', esc_attr( $p['description'] ) );
		$out[] = sprintf( '<meta property="og:locale" content="%s">', esc_attr( $p['ogLocale'] ) );
		if ( '' !== $p['ogImage'] ) {
			$out[] = sprintf( '<meta property="og:image" content="%s">', esc_url( $p['ogImage'] ) );
			$out[] = '<meta name="twitter:card" content="summary_large_image">';
		}
		$out[] = sprintf( '<meta name="theme-color" content="%s">', esc_attr( $p['themeColor'] ) );
		$favicon = $page['model']['site']['favicon'] ?? '';
		if ( '' !== (string) $favicon && ! has_site_icon() ) {
			$out[] = sprintf( '<link rel="icon" href="%s">', esc_url( $favicon ) );
		}
		foreach ( $p['preload'] as $font ) {
			$out[] = sprintf( '<link rel="preload" href="%s" as="font" type="font/woff2" crossorigin>', esc_url( $font['href'] ) );
		}
		if ( '' !== $p['jsonLd'] ) {
			// Built by Html::inline_json(): "<", ">" and "&" are escaped, so it cannot end the script element.
			$out[] = '<script type="application/ld+json">' . $p['jsonLd'] . '</script>';
		}
		// Every value above is escaped where it is printed.
		echo implode( "\n", $out ) . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	}

	/**
	 * The site's pages use no block styles: WordPress's block CSS is left out of them (it stays for WordPress's
	 * own posts and pages).
	 */
	public static function lean(): void {
		$kind = Site\Router::request()['kind'] ?? '';
		if ( '' === $kind || 'wp' === $kind ) {
			return;
		}
		foreach ( array( 'wp-block-library', 'wp-block-library-theme', 'classic-theme-styles', 'global-styles' ) as $handle ) {
			wp_dequeue_style( $handle );
		}
	}

	/**
	 * No emoji script and styles: the designs use their own icons.
	 */
	public static function no_emoji(): void {
		remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
		remove_action( 'wp_print_styles', 'print_emoji_styles' );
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
