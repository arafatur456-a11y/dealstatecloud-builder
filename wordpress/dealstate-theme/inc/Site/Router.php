<?php
/**
 * The site's addresses: /en/… and /ar/…, as the static sites have them.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Content\Model;
use DealState\Editor\Elementor;
use DealState\Render\ContentViews;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Serves every page of the site in each language from the same content (decision P1): /ar/, /ar/projects/,
 * /ar/projects/<slug>/, /en/properties/<slug>/ and so on, with the 404 page for anything else under a language.
 * The site's root sends visitors to the main language. Listings and projects link to these addresses (also in
 * what livix-saas sends the ERP); WordPress's own posts and pages are shown in the design's header and footer.
 */
final class Router {
	/** Raise when the rewrite rules change, so they are written again. */
	const RULES_VERSION = '1';

	/**
	 * The current request: kind "site" (a page of the site), "not-found", "edit" (Elementor's preview of a site
	 * page) or "wp" (WordPress's own content).
	 *
	 * @var array{kind: string, lang: string, page: array}|null
	 */
	private static $request = null;

	/** Hooks. */
	public static function boot(): void {
		add_action( 'init', array( self::class, 'rules' ), 20 );
		add_filter( 'query_vars', array( self::class, 'query_vars' ) );
		add_action( 'after_switch_theme', array( self::class, 'activate' ) );
		add_action( 'template_redirect', array( self::class, 'route' ), 1 );
		add_filter( 'redirect_canonical', array( self::class, 'keep_our_addresses' ) );
		add_filter( 'post_type_link', array( self::class, 'permalink' ), 10, 2 );
		add_filter( 'body_class', array( self::class, 'body_class' ) );
		add_filter( 'wp_robots', array( self::class, 'robots' ) );
		add_filter( 'wp_sitemaps_post_types', array( self::class, 'sitemap_post_types' ) );
		add_filter( 'wp_sitemaps_add_provider', array( self::class, 'sitemap_providers' ), 10, 2 );
		add_action( 'init', array( self::class, 'sitemap' ), 30 );
	}

	/**
	 * The rewrite rules for /en/… and /ar/….
	 */
	public static function rules(): void {
		add_rewrite_rule( '^(en|ar)/?$', 'index.php?dsb_lang=$matches[1]&dsb_path=', 'top' );
		add_rewrite_rule( '^(en|ar)/(.+?)/?$', 'index.php?dsb_lang=$matches[1]&dsb_path=$matches[2]', 'top' );
		if ( get_option( 'dealstate_rules' ) !== self::RULES_VERSION ) {
			flush_rewrite_rules( false );
			update_option( 'dealstate_rules', self::RULES_VERSION, true );
		}
	}

	/**
	 * Language and path as query variables.
	 *
	 * @param string[] $vars Query variables.
	 * @return string[]
	 */
	public static function query_vars( $vars ) {
		$vars[] = 'dsb_lang';
		$vars[] = 'dsb_path';
		return $vars;
	}

	/**
	 * On activation: addresses need "pretty" permalinks; a site still on plain ones is switched to /%postname%/.
	 */
	public static function activate(): void {
		if ( '' === (string) get_option( 'permalink_structure' ) ) {
			update_option( 'permalink_structure', '/%postname%/' );
		}
		delete_option( 'dealstate_rules' );
	}

	/**
	 * The address of a page of the site.
	 *
	 * @param string $lang Language.
	 * @param string $path Path inside the language ("", "projects/x").
	 * @return string
	 */
	public static function url( string $lang, string $path = '' ): string {
		return home_url( ContentViews::page_url( $lang, $path ) );
	}

	/**
	 * The current request (see $request), worked out on template_redirect.
	 *
	 * @return array|null
	 */
	public static function request(): ?array {
		return self::$request;
	}

	/**
	 * The request's language.
	 *
	 * @return string
	 */
	public static function lang(): string {
		return self::$request['lang'] ?? Settings::main_lang();
	}

	/**
	 * Works out what to show, or redirects.
	 */
	public static function route(): void {
		global $wp_query;
		// WordPress's own answers: feeds, robots.txt, sitemaps, the icon.
		if ( is_feed() || is_robots() || is_favicon() || is_trackback() || '' !== (string) get_query_var( 'sitemap' ) ) {
			return;
		}
		$lang = (string) get_query_var( 'dsb_lang' );
		$main = Settings::main_lang();
		// WordPress's own search (?s=…, the search widget) → the listings search, in the page's language.
		if ( is_search() && ! is_customize_preview() && isset( ( Settings::demo()['config']['pages'] ?? array() )['listings'] ) ) {
			$words = trim( (string) get_search_query( false ) );
			$to    = self::url( in_array( $lang, Settings::languages(), true ) ? $lang : $main, 'properties' );
			wp_safe_redirect( '' !== $words ? add_query_arg( 'q', rawurlencode( $words ), $to ) : $to, 302 );
			exit;
		}
		if ( '' !== $lang ) {
			$path = trim( (string) get_query_var( 'dsb_path' ), '/' );
			// The static sites' addresses end with a slash; the same page has one address.
			$uri = (string) wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '', PHP_URL_PATH );
			if ( '' !== $uri && '/' !== substr( $uri, -1 ) && ! is_customize_preview() ) {
				wp_safe_redirect( self::url( $lang, $path ), 301 );
				exit;
			}
			$site = Theme::site();
			$page = $site && in_array( $lang, Settings::languages(), true ) ? ( $site->page( $path ) ?? Profiles::page( $lang, $path ) ) : null;
			if ( $wp_query ) {
				$wp_query->is_404  = false;
				$wp_query->is_home = false;
			}
			if ( $page ) {
				self::$request = array(
					'kind' => 'site',
					'lang' => $lang,
					'page' => $page,
				);
				status_header( 200 );
			} else {
				self::not_found( in_array( $lang, Settings::languages(), true ) ? $lang : $main );
			}
			self::rebase();
			return;
		}
		if ( is_front_page() || is_home() ) {
			if ( ! is_customize_preview() && ! is_paged() ) {
				wp_safe_redirect( self::url( $main ), 302 );
				exit;
			}
			self::$request = array(
				'kind' => 'site',
				'lang' => $main,
				'page' => Theme::site() ? (array) Theme::site()->page( '' ) : array(),
			);
			self::rebase();
			return;
		}
		if ( is_singular( Pages::TYPE ) ) {
			$of = Pages::of( (int) get_queried_object_id() );
			// Elementor's preview: the page in the site's header and footer, its content drawn by Elementor.
			if ( $of && Theme::design() === $of['design'] && Elementor::is_preview() ) {
				self::$request = array(
					'kind' => 'edit',
					'lang' => Elementor::edit_lang(),
					'page' => Elementor::sample_page( $of['key'] ),
				);
				status_header( 200 );
				nocache_headers();
				self::rebase();
				return;
			}
			$sample = $of ? Elementor::sample_page( $of['key'] ) : null;
			wp_safe_redirect( self::url( $main, $sample ? $sample['path'] : '' ), 302 );
			exit;
		}
		if ( is_singular( array( Model::PROPERTY, Model::PROJECT ) ) && ! is_preview() ) {
			$target = get_permalink();
			if ( $target && false === strpos( $target, '?' ) ) {
				wp_safe_redirect( $target, 301 );
				exit;
			}
		}
		if ( is_404() ) {
			self::not_found( $main );
			self::rebase();
			return;
		}
		self::$request = array(
			'kind' => 'wp',
			'lang' => $main,
			'page' => \DealState\Render\Site::not_found(),
		);
	}

	/**
	 * The 404 page in a language.
	 *
	 * @param string $lang Language.
	 */
	private static function not_found( string $lang ): void {
		self::$request = array(
			'kind' => 'not-found',
			'lang' => $lang,
			'page' => \DealState\Render\Site::not_found(),
		);
		status_header( 404 );
		nocache_headers();
	}

	/**
	 * In a folder (example.com/site/), the pages' root-relative links get the folder, as rebase.ts does for
	 * the platform's previews.
	 */
	private static function rebase(): void {
		$base = Settings::base_path();
		if ( '' !== $base ) {
			ob_start(
				static function ( $html ) use ( $base ) {
					return self::rebase_html( (string) $html, $base );
				}
			);
		}
	}

	/**
	 * Root-relative links in HTML → under the folder (packages/renderer/src/rebase.ts, rebaseHtml).
	 *
	 * @param string $html HTML.
	 * @param string $base "/folder".
	 * @return string
	 */
	public static function rebase_html( string $html, string $base ): string {
		$html = (string) preg_replace( '#(\s(?:href|src|action|poster|data-[\w-]+)=")/(?!/)#', '$1' . $base . '/', $html );
		return (string) preg_replace( '#url\(\s*([\'"]?)/(?!/)#', 'url($1' . $base . '/', $html );
	}

	/**
	 * WordPress would "correct" /ar/x to its own guesses; the router handles the site's addresses.
	 *
	 * @param string|false $redirect Redirect.
	 * @return string|false
	 */
	public static function keep_our_addresses( $redirect ) {
		return '' !== (string) get_query_var( 'dsb_lang' ) ? false : $redirect;
	}

	/**
	 * Listings, units and projects link to their page in the main language (also in the ERP's records).
	 *
	 * @param string   $url  Permalink.
	 * @param \WP_Post $post Post.
	 * @return string
	 */
	public static function permalink( $url, $post ) {
		if ( ! $post instanceof \WP_Post || ! in_array( $post->post_type, array( Model::PROPERTY, Model::PROJECT ), true ) || '' === $post->post_name ) {
			return $url;
		}
		$pages = Settings::demo()['config']['pages'] ?? array();
		$main  = Settings::main_lang();
		if ( Model::PROJECT === $post->post_type ) {
			return isset( $pages['project'] ) ? self::url( $main, 'projects/' . $post->post_name ) : self::url( $main );
		}
		$project = (int) get_post_meta( $post->ID, Model::UNIT_OF, true );
		if ( $project ) {
			return (string) get_permalink( $project );
		}
		if ( isset( $pages['property'] ) ) {
			return self::url( $main, 'properties/' . $post->post_name );
		}
		$slug = (string) get_post_meta( $post->ID, Model::META_PROJECT, true );
		return '' !== $slug && isset( $pages['project'] ) ? self::url( $main, 'projects/' . $slug ) : self::url( $main );
	}

	/**
	 * The 404 page is not indexed.
	 *
	 * @param array $robots Robots directives.
	 * @return array
	 */
	public static function robots( $robots ) {
		if ( 'not-found' === ( self::$request['kind'] ?? '' ) ) {
			$robots['noindex'] = true;
		}
		return $robots;
	}

	/**
	 * The static sites' body classes ("page page--home").
	 *
	 * @param string[] $classes Classes.
	 * @return string[]
	 */
	public static function body_class( $classes ) {
		if ( self::$request ) {
			$classes[] = 'page';
			$classes[] = 'page--' . sanitize_html_class( self::$request['page']['key'] ?? 'home' );
		}
		return array_values( array_unique( $classes ) );
	}

	/**
	 * Listings, units and projects are in the theme's own sitemap (both languages), not WordPress's.
	 *
	 * @param array $types Post types.
	 * @return array
	 */
	public static function sitemap_post_types( $types ) {
		unset( $types[ Model::PROPERTY ], $types[ Model::PROJECT ] );
		return $types;
	}

	/**
	 * No author pages: the theme does not show them.
	 *
	 * @param mixed  $provider Provider.
	 * @param string $name     Name.
	 * @return mixed
	 */
	public static function sitemap_providers( $provider, $name ) {
		return 'users' === $name ? false : $provider;
	}

	/** Registers the theme's sitemap. */
	public static function sitemap(): void {
		if ( function_exists( 'wp_register_sitemap_provider' ) ) {
			wp_register_sitemap_provider( 'dealstate', new Sitemap() );
		}
	}

	/**
	 * Every page of the site in every language, for the sitemap.
	 *
	 * @return string[]
	 */
	public static function all_urls(): array {
		$site = Theme::site();
		$urls = array();
		if ( $site ) {
			foreach ( Settings::languages() as $lang ) {
				foreach ( $site->pages() as $page ) {
					$urls[] = self::url( $lang, $page['path'] );
				}
			}
			// An account profile with an agent page's address is served as the agent page: listed once.
			$urls = array_values( array_unique( array_merge( $urls, Profiles::urls() ) ) );
		}
		return $urls;
	}
}
