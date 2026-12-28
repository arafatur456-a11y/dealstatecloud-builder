<?php
/**
 * The site's pages as WordPress posts: their sections, edited in Elementor.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Editor\Document;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * One `dsb_page` post per design and page (home, projects, about, …; the property and project pages are the
 * layout every listing and project uses). The post keeps the page's sections in `_dsb_sections`, in the static
 * sites' shape (SiteConfig pages.<key>.sections), and the site renders them in place of the design's demo
 * sections. Elementor edits the post (W4); the sections stay in the post's meta, so the site renders the same
 * with Elementor switched off (decision P2). A page without a published post shows the demo's sections.
 */
final class Pages {
	const TYPE          = 'dsb_page';
	const META_DESIGN   = '_dsb_design';
	const META_KEY      = '_dsb_page';
	const META_SECTIONS = '_dsb_sections';

	/** The schema's section ids (site-config.ts): also the sections' HTML anchors. */
	const UID = '/^[a-z][a-z0-9-]{0,31}$/';

	/** Hooks. */
	public static function boot(): void {
		add_action( 'init', array( self::class, 'register' ), 5 );
	}

	/** The post type: not public (the router shows its sections at /en/… and /ar/…). */
	public static function register(): void {
		register_post_type(
			self::TYPE,
			array(
				'labels'              => array(
					'name'          => __( 'Site pages', 'dealstate' ),
					'singular_name' => __( 'Site page', 'dealstate' ),
					'edit_item'     => __( 'Edit site page', 'dealstate' ),
				),
				'public'              => false,
				// Elementor's editor previews the post at its own address (the router answers it).
				'publicly_queryable'  => true,
				'exclude_from_search' => true,
				'show_ui'             => true,
				'show_in_menu'        => false,
				'show_in_nav_menus'   => false,
				'show_in_rest'        => false,
				'has_archive'         => false,
				'rewrite'             => false,
				'query_var'           => self::TYPE,
				'capability_type'     => 'page',
				'map_meta_cap'        => true,
				'supports'            => array( 'title', 'editor', 'revisions', 'elementor' ),
			)
		);
	}

	/**
	 * The post of a design's page (any status but trash), or 0.
	 *
	 * @param string $design Design id.
	 * @param string $key    Page key.
	 * @return int
	 */
	public static function find( string $design, string $key ): int {
		$ids = get_posts(
			array(
				'post_type'        => self::TYPE,
				'post_status'      => array( 'publish', 'draft', 'pending', 'private', 'future' ),
				'posts_per_page'   => 1,
				'orderby'          => 'ID',
				'order'            => 'ASC',
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'suppress_filters' => true,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- two meta keys on a handful of posts.
				'meta_query'       => array(
					array(
						'key'   => self::META_DESIGN,
						'value' => $design,
					),
					array(
						'key'   => self::META_KEY,
						'value' => $key,
					),
				),
			)
		);
		return $ids ? (int) $ids[0] : 0;
	}

	/**
	 * The sections of a design's page when its post is published, else null (the demo's are used).
	 *
	 * @param string $design Design id.
	 * @param string $key    Page key.
	 * @return array[]|null
	 */
	public static function sections( string $design, string $key ): ?array {
		$id = self::find( $design, $key );
		if ( ! $id || 'publish' !== get_post_status( $id ) ) {
			return null;
		}
		return self::stored( $id );
	}

	/**
	 * The sections of every published page of a design (one query).
	 *
	 * @param string $design Design id.
	 * @return array<string, array[]> Page key → sections.
	 */
	public static function published( string $design ): array {
		$out = array();
		$ids = get_posts(
			array(
				'post_type'        => self::TYPE,
				'post_status'      => 'publish',
				'posts_per_page'   => 50,
				'orderby'          => 'ID',
				'order'            => 'ASC',
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'suppress_filters' => true,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key,WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- one key on a handful of posts.
				'meta_key'         => self::META_DESIGN,
				'meta_value'       => $design, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
			)
		);
		foreach ( $ids as $id ) {
			$key      = (string) get_post_meta( $id, self::META_KEY, true );
			$sections = self::stored( (int) $id );
			if ( '' !== $key && null !== $sections && ! isset( $out[ $key ] ) ) {
				$out[ $key ] = $sections;
			}
		}
		return $out;
	}

	/**
	 * A post's stored sections, or null.
	 *
	 * @param int $id Post id.
	 * @return array[]|null
	 */
	public static function stored( int $id ): ?array {
		$sections = json_decode( (string) get_post_meta( $id, self::META_SECTIONS, true ), true );
		return is_array( $sections ) ? self::clean( $sections ) : null;
	}

	/**
	 * Keeps a post's sections.
	 *
	 * @param int     $id       Post id.
	 * @param array[] $sections Sections.
	 */
	public static function store( int $id, array $sections ): void {
		update_post_meta( $id, self::META_SECTIONS, wp_slash( (string) wp_json_encode( self::clean( $sections ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) ) );
	}

	/**
	 * Sections in the schema's shape: uid, type, enabled, data; ids unique on the page and valid as anchors.
	 *
	 * @param array $sections Sections.
	 * @return array[]
	 */
	public static function clean( array $sections ): array {
		$out  = array();
		$seen = array();
		foreach ( array_slice( $sections, 0, 60 ) as $section ) {
			if ( ! is_array( $section ) || ! is_string( $section['type'] ?? null ) || ! preg_match( '/^[a-z0-9][a-z0-9-]{0,63}$/', $section['type'] ) ) {
				continue;
			}
			$uid    = self::uid( (string) ( $section['uid'] ?? '' ), $section['type'], $seen );
			$seen[] = $uid;
			$data   = $section['data'] ?? array();
			$out[]  = array(
				'uid'     => $uid,
				'type'    => $section['type'],
				'enabled' => false !== ( $section['enabled'] ?? true ),
				'data'    => is_array( $data ) || $data instanceof \stdClass ? $data : array(),
			);
		}
		return $out;
	}

	/**
	 * A valid, unused section id: from the one given, or from the type ("lead-form", "lead-form-2").
	 *
	 * @param string   $uid  Wanted id.
	 * @param string   $type Section type.
	 * @param string[] $used Ids already on the page.
	 * @return string
	 */
	public static function uid( string $uid, string $type, array $used ): string {
		$uid = trim( (string) preg_replace( '/[^a-z0-9-]+/', '-', strtolower( trim( $uid ) ) ), '-' );
		if ( '' === $uid ) {
			$uid = $type;
		}
		if ( ! preg_match( '/^[a-z]/', $uid ) ) {
			$uid = 's-' . $uid;
		}
		$uid  = rtrim( substr( $uid, 0, 32 ), '-' );
		$base = rtrim( substr( $uid, 0, 29 ), '-' );
		$n = 2;
		while ( in_array( $uid, $used, true ) ) {
			$uid = $base . '-' . $n++;
		}
		return $uid;
	}

	/**
	 * Creates a design's page post from the demo's sections (with its Elementor layout), or returns the one
	 * there is.
	 *
	 * @param string     $design   Design id.
	 * @param string     $key      Page key.
	 * @param array|null $sections The sections to start from (the demo's by default).
	 * @return int Post id, 0 when the design has no such page.
	 */
	public static function create( string $design, string $key, ?array $sections = null ): int {
		$existing = self::find( $design, $key );
		if ( $existing ) {
			return $existing;
		}
		$demo = Settings::demo( $design )['config']['pages'][ $key ] ?? null;
		if ( ! is_array( $demo ) ) {
			return 0;
		}
		$id = wp_insert_post(
			array(
				'post_type'   => self::TYPE,
				'post_status' => 'publish',
				'post_title'  => self::title( $design, $key ),
				'post_name'   => $design . '-' . $key,
			),
			true
		);
		if ( is_wp_error( $id ) || ! $id ) {
			return 0;
		}
		update_post_meta( $id, self::META_DESIGN, $design );
		update_post_meta( $id, self::META_KEY, $key );
		$sections = self::clean( $sections ?? (array) $demo['sections'] );
		self::store( $id, $sections );
		Document::write_layout( $id, $design, $sections );
		return (int) $id;
	}

	/**
	 * "Home · Skyline".
	 *
	 * @param string $design Design id.
	 * @param string $key    Page key.
	 * @return string
	 */
	public static function title( string $design, string $key ): string {
		$names = self::page_names();
		$lang  = 0 === strpos( get_user_locale(), 'ar' ) ? 'ar' : 'en';
		$name  = Settings::manifest( $design )['name'][ $lang ] ?? $design;
		return ( $names[ $key ][ $lang ] ?? $key ) . ' · ' . $name;
	}

	/**
	 * The page keys' names.
	 *
	 * @return array<string, array{en: string, ar: string}>
	 */
	public static function page_names(): array {
		return array(
			'home'     => array(
				'en' => 'Home',
				'ar' => 'الرئيسية',
			),
			'projects' => array(
				'en' => 'Projects',
				'ar' => 'المشاريع',
			),
			'project'  => array(
				'en' => 'Project page',
				'ar' => 'صفحة المشروع',
			),
			'listings' => array(
				'en' => 'Properties',
				'ar' => 'العقارات',
			),
			'property' => array(
				'en' => 'Property page',
				'ar' => 'صفحة العقار',
			),
			'about'    => array(
				'en' => 'About',
				'ar' => 'من نحن',
			),
			'contact'  => array(
				'en' => 'Contact',
				'ar' => 'تواصل معنا',
			),
			'sell'           => array(
				'en' => 'Sell',
				'ar' => 'بيع عقارك',
			),
			'neighbourhoods' => array(
				'en' => 'Neighbourhoods',
				'ar' => 'الأحياء',
			),
			'agents'         => array(
				'en' => 'Agents',
				'ar' => 'المستشارون',
			),
			'agent'          => array(
				'en' => 'Agent page',
				'ar' => 'صفحة المستشار',
			),
			'journal'        => array(
				'en' => 'Journal',
				'ar' => 'المجلة',
			),
			'off-market'     => array(
				'en' => 'Off-market',
				'ar' => 'خارج السوق',
			),
			'services'       => array(
				'en' => 'Services',
				'ar' => 'الخدمات',
			),
			'countries'      => array(
				'en' => 'Countries',
				'ar' => 'الدول',
			),
			'country'        => array(
				'en' => 'Country page',
				'ar' => 'صفحة الدولة',
			),
			'knowledge'      => array(
				'en' => 'Knowledge base',
				'ar' => 'قاعدة المعرفة',
			),
			'reviews'        => array(
				'en' => 'Reviews',
				'ar' => 'التقييمات',
			),
			'account'        => array(
				'en' => 'My account',
				'ar' => 'حسابي',
			),
			'corporate'      => array(
				'en' => 'Corporate',
				'ar' => 'الشركة',
			),
			'upcoming'       => array(
				'en' => 'Upcoming projects',
				'ar' => 'المشاريع القادمة',
			),
			'careers'        => array(
				'en' => 'Careers',
				'ar' => 'الوظائف',
			),
			'media'          => array(
				'en' => 'Media',
				'ar' => 'المركز الإعلامي',
			),
			'enquire'        => array(
				'en' => 'Enquire',
				'ar' => 'استفسر',
			),
			'destination'    => array(
				'en' => 'Destination page',
				'ar' => 'صفحة الوجهة',
			),
			'insight'        => array(
				'en' => 'Insight page',
				'ar' => 'صفحة المقال',
			),
		);
	}

	/**
	 * The design and page key of a site page post, or null.
	 *
	 * @param int $id Post id.
	 * @return array{design: string, key: string}|null
	 */
	public static function of( int $id ): ?array {
		if ( get_post_type( $id ) !== self::TYPE ) {
			return null;
		}
		$design = (string) get_post_meta( $id, self::META_DESIGN, true );
		$key    = (string) get_post_meta( $id, self::META_KEY, true );
		return '' !== $design && '' !== $key ? array(
			'design' => $design,
			'key'    => $key,
		) : null;
	}

	/**
	 * The active design's pages, with their posts.
	 *
	 * @return array<string, int> Page key → post id (0 when there is none yet).
	 */
	public static function active(): array {
		$design = Theme::design();
		$out    = array();
		foreach ( array_keys( Settings::demo( $design )['config']['pages'] ?? array() ) as $key ) {
			$out[ $key ] = self::find( $design, $key );
		}
		return $out;
	}
}
