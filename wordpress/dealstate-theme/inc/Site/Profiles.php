<?php
/**
 * Agent and developer profiles: the site's registered agents, agencies and developers, each with a public page.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Content\Model;
use DealState\Render\ContentViews;
use DealState\Render\Site as SiteRenderer;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * A profile belongs to a WordPress account with one of the website account roles that livix-saas maps to ERP
 * contact categories (houzez_agent, houzez_agency, houzez_marketer → agent; houzez_developer,
 * houzez_development → developer). Its page, /en/agents/<name>/ or /en/developers/<name>/, exists only when
 * the account chose to have a public profile and is not waiting for approval in livix-saas. Listings and
 * projects name their agent and developer (meta below) and link to the profile.
 *
 * The page is made of the design's own sections, so it looks like the rest of the site: agent-bio (agent
 * designs) or about-split (developer designs) for the person, then listings-grid and projects-grid for what they
 * market, where the design has them.
 */
final class Profiles {
	/** Website account roles → profile kind. */
	const ROLES = array(
		'houzez_agent'       => 'agent',
		'houzez_agency'      => 'agent',
		'houzez_marketer'    => 'agent',
		'houzez_developer'   => 'developer',
		'houzez_development' => 'developer',
	);

	/** The roles the theme adds when no theme or plugin has (livix-saas gives accounts these roles). */
	const ROLE_NAMES = array(
		'houzez_buyer'       => 'Buyer',
		'houzez_owner'       => 'Owner',
		'houzez_agent'       => 'Agent',
		'houzez_agency'      => 'Agency',
		'houzez_marketer'    => 'Marketer',
		'houzez_developer'   => 'Developer',
		'houzez_development' => 'Development company',
	);

	/** Address of each kind's profiles inside a language. */
	const PATH = array(
		'agent'     => 'agents',
		'developer' => 'developers',
	);

	/** User meta: "1" when the account has a public profile. */
	const META_PUBLIC = 'dsb_profile_public';
	/** User meta: name, title and bio per language (dsb_profile_name_en …). */
	const META_TEXT = 'dsb_profile_';
	/** User meta: the photo ("wp:<attachment id>"). */
	const META_PHOTO = 'dsb_profile_photo';
	/** User meta: "1" to show the account's email address. */
	const META_SHOW_EMAIL = 'dsb_profile_show_email';
	/** User meta shared with livix-saas (it sends them to the ERP contact). */
	const META_PHONE    = 'phone';
	const META_WHATSAPP = 'whatsapp';
	const META_FAL      = 'val_number';
	/** livix-saas: the account waits for approval. */
	const META_PENDING = 'livix_pending_approval';

	/** Post meta on listings and projects: the user ID of their agent and of their developer. */
	const META_AGENT     = '_dsb_agent';
	const META_DEVELOPER = '_dsb_developer';

	const TEXTS = array( 'name', 'title', 'bio' );

	/** Hooks. */
	public static function boot(): void {
		add_action( 'init', array( self::class, 'roles' ), 5 );
	}

	/** Adds the website account roles that no theme or plugin has added (reading only). */
	public static function roles(): void {
		foreach ( self::ROLE_NAMES as $role => $name ) {
			if ( ! get_role( $role ) ) {
				add_role( $role, $name, array( 'read' => true ) );
			}
		}
	}

	/**
	 * The kind of profile an account can have: "agent", "developer" or "" (none).
	 *
	 * @param \WP_User $user Account.
	 * @return string
	 */
	public static function kind( \WP_User $user ): string {
		$kind = '';
		foreach ( (array) $user->roles as $role ) {
			if ( isset( self::ROLES[ $role ] ) ) {
				$kind = self::ROLES[ $role ];
				break;
			}
		}
		/**
		 * The profile kind of an account ("agent", "developer" or "" for none), for other roles.
		 *
		 * @param string   $kind Kind.
		 * @param \WP_User $user Account.
		 */
		$kind = (string) apply_filters( 'dealstate_profile_kind', $kind, $user );
		return isset( self::PATH[ $kind ] ) ? $kind : '';
	}

	/**
	 * Has the account a public profile page?
	 *
	 * @param \WP_User $user Account.
	 * @return bool
	 */
	public static function is_public( \WP_User $user ): bool {
		return '' !== self::kind( $user )
			&& '1' === (string) get_user_meta( $user->ID, self::META_PUBLIC, true )
			&& ! get_user_meta( $user->ID, self::META_PENDING, true );
	}

	/**
	 * Accounts that can be chosen as an agent or developer.
	 *
	 * @param string $kind "agent" or "developer".
	 * @return \WP_User[]
	 */
	public static function accounts( string $kind ): array {
		$roles = array_keys( array_filter( self::ROLES, static fn( $k ) => $k === $kind ) );
		$users = get_users(
			array(
				'role__in' => $roles,
				'orderby'  => 'display_name',
				'number'   => 1000,
			)
		);
		return array_values( array_filter( $users, static fn( $u ) => self::kind( $u ) === $kind ) );
	}

	/**
	 * A text of the profile in a language (the other language's when this one is empty).
	 *
	 * @param \WP_User $user Account.
	 * @param string   $key  name, title or bio.
	 * @param string   $lang Language.
	 * @return string
	 */
	public static function text( \WP_User $user, string $key, string $lang ): string {
		$own = trim( (string) get_user_meta( $user->ID, self::META_TEXT . $key . '_' . $lang, true ) );
		if ( '' !== $own ) {
			return $own;
		}
		$other = trim( (string) get_user_meta( $user->ID, self::META_TEXT . $key . '_' . ( 'ar' === $lang ? 'en' : 'ar' ), true ) );
		return '' !== $other || 'name' !== $key ? $other : (string) $user->display_name;
	}

	/**
	 * A text in both languages ({en, ar}), as section data has it.
	 *
	 * @param \WP_User $user Account.
	 * @param string   $key  name, title or bio.
	 * @return array{en: string, ar: string}
	 */
	private static function texts( \WP_User $user, string $key ): array {
		return array(
			'en' => self::text( $user, $key, 'en' ),
			'ar' => self::text( $user, $key, 'ar' ),
		);
	}

	/**
	 * The profile's address in a language (root-relative, as the site's links are).
	 *
	 * @param \WP_User $user Account.
	 * @param string   $lang Language.
	 * @return string
	 */
	public static function url( \WP_User $user, string $lang ): string {
		return ContentViews::page_url( $lang, self::PATH[ self::kind( $user ) ] . '/' . $user->user_nicename );
	}

	/**
	 * Phone, WhatsApp and email in the site view's shape (only those the account has).
	 *
	 * @param \WP_User $user Account.
	 * @return array
	 */
	public static function contact( \WP_User $user ): array {
		$out   = array();
		$phone = preg_replace( '/[^\d+]/', '', (string) get_user_meta( $user->ID, self::META_PHONE, true ) );
		if ( preg_match( '/^\+?\d{6,15}$/', $phone ) ) {
			$out['phone']        = $phone;
			$out['phoneHref']    = 'tel:' . $phone;
			$out['phoneDisplay'] = SiteRenderer::display_phone( $phone );
		}
		$whatsapp = preg_replace( '/[^\d+]/', '', (string) get_user_meta( $user->ID, self::META_WHATSAPP, true ) );
		if ( preg_match( '/^\+?\d{6,15}$/', $whatsapp ) ) {
			$out['whatsappHref']    = 'https://wa.me/' . preg_replace( '/\D/', '', $whatsapp );
			$out['whatsappDisplay'] = SiteRenderer::display_phone( $whatsapp );
		}
		if ( '1' === (string) get_user_meta( $user->ID, self::META_SHOW_EMAIL, true ) && is_email( $user->user_email ) ) {
			$out['email'] = $user->user_email;
		}
		return $out;
	}

	/**
	 * The agent's FAL licence (10 digits), for agents only.
	 *
	 * @param \WP_User $user Account.
	 * @return string
	 */
	public static function fal( \WP_User $user ): string {
		$fal = preg_replace( '/\D/', '', (string) get_user_meta( $user->ID, self::META_FAL, true ) );
		return 'agent' === self::kind( $user ) && 10 === strlen( $fal ) ? $fal : '';
	}

	/**
	 * The listing's or project's agent and developer, as the property and project templates show them.
	 *
	 * @param string                    $kind   "property" or "project".
	 * @param string                    $slug   Its slug.
	 * @param \DealState\Render\Locale $locale Locale.
	 * @return array{agent: array|null, developer: array|null}
	 */
	public static function people( string $kind, string $slug, $locale ): array {
		$post = get_page_by_path( $slug, OBJECT, 'project' === $kind ? Model::PROJECT : Model::PROPERTY );
		$out  = array(
			'agent'     => null,
			'developer' => null,
		);
		if ( ! $post ) {
			return $out;
		}
		foreach ( array( 'agent' => self::META_AGENT, 'developer' => self::META_DEVELOPER ) as $role => $meta ) {
			$user = get_userdata( (int) get_post_meta( $post->ID, $meta, true ) );
			if ( $user && self::is_public( $user ) && self::kind( $user ) === $role ) {
				$out[ $role ] = self::link_view( $user, $locale->lang );
			}
		}
		return $out;
	}

	/**
	 * A profile as a link: name, title, photo, address and contact details.
	 *
	 * @param \WP_User $user Account.
	 * @param string   $lang Language.
	 * @return array
	 */
	private static function link_view( \WP_User $user, string $lang ): array {
		$photo = (string) get_user_meta( $user->ID, self::META_PHOTO, true );
		return array(
			'name'    => self::text( $user, 'name', $lang ),
			'title'   => self::text( $user, 'title', $lang ),
			'photo'   => '' !== $photo ? Settings::media_url( $photo ) : '',
			'url'     => self::url( $user, $lang ),
			'contact' => self::contact( $user ),
		);
	}

	/**
	 * The slugs of the published listings (not units) or projects whose agent or developer is the account.
	 *
	 * @param \WP_User $user Account.
	 * @param string   $type Model::PROPERTY or Model::PROJECT.
	 * @return string[]
	 */
	public static function slugs( \WP_User $user, string $type ): array {
		$meta  = array(
			array(
				'key'   => 'developer' === self::kind( $user ) ? self::META_DEVELOPER : self::META_AGENT,
				'value' => (string) $user->ID,
			),
		);
		if ( Model::PROPERTY === $type ) {
			$meta[] = array(
				'key'     => Model::UNIT_OF,
				'compare' => 'NOT EXISTS',
			);
		}
		$posts = get_posts(
			array(
				'post_type'        => $type,
				'post_status'      => 'publish',
				'posts_per_page'   => -1,
				'orderby'          => array(
					'menu_order' => 'ASC',
					'ID'         => 'ASC',
				),
				'meta_query'       => $meta, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_query
				'suppress_filters' => true,
			)
		);
		return array_values( array_filter( wp_list_pluck( $posts, 'post_name' ) ) );
	}

	/**
	 * The account of a profile address ("agents/<name>"), if it has a public profile of that kind.
	 *
	 * @param string $path Path inside a language.
	 * @return \WP_User|null
	 */
	public static function from_path( string $path ): ?\WP_User {
		if ( ! preg_match( '#^(agents|developers)/([^/]+)$#', trim( $path, '/' ), $m ) ) {
			return null;
		}
		$user = get_user_by( 'slug', $m[2] );
		if ( ! $user || ! self::is_public( $user ) || self::PATH[ self::kind( $user ) ] !== $m[1] ) {
			return null;
		}
		return $user;
	}

	/**
	 * A profile's page for the site renderer (Render\Site::page_view): its sections, SEO and the person's
	 * contact details, or null when the address is not a public profile.
	 *
	 * @param string $lang Language.
	 * @param string $path Path inside the language.
	 * @return array|null
	 */
	public static function page( string $lang, string $path ): ?array {
		$user = self::from_path( $path );
		if ( ! $user ) {
			return null;
		}
		$kind     = self::kind( $user );
		$manifest = Settings::manifest( Theme::design() );
		$types    = array_column( $manifest['sections'], 'type' );
		$strings  = self::strings();
		$label    = static function ( string $key, array $vars = array() ) use ( $strings ): array {
			$out = array();
			foreach ( array( 'en', 'ar' ) as $l ) {
				$out[ $l ] = strtr( (string) ( $strings[ $l ][ $key ] ?? '' ), array_combine( array_map( static fn( $k ) => '{' . $k . '}', array_keys( $vars ) ), array_column( array_values( $vars ), $l ) ) ?: array() );
			}
			return $out;
		};
		$name     = self::texts( $user, 'name' );
		$title    = self::texts( $user, 'title' );
		$bio      = self::texts( $user, 'bio' );
		$photo    = (string) get_user_meta( $user->ID, self::META_PHOTO, true );
		// No photo yet: a neutral silhouette, so the design's portrait frame is not empty.
		$portrait = '' !== $photo ? $photo : 'theme:assets/profile.svg';
		$fal      = self::fal( $user );
		$contact  = self::contact( $user );
		$listings = isset( ( Settings::demo()['config']['pages'] ?? array() )['property'] ) ? self::slugs( $user, Model::PROPERTY ) : array();
		$projects = isset( ( Settings::demo()['config']['pages'] ?? array() )['project'] ) ? self::slugs( $user, Model::PROJECT ) : array();
		$eyebrow  = $label( 'agent' === $kind ? 'profileAgent' : 'profileDeveloper' );

		$none     = array(
			'en' => '',
			'ar' => '',
		);
		$sections = array();
		if ( in_array( 'page-hero', $types, true ) ) {
			// The page's heading (h1), as the site's other pages have it.
			$sections[] = array(
				'uid'     => 'profile-hero',
				'type'    => 'page-hero',
				'enabled' => true,
				'data'    => array(
					'eyebrow' => $eyebrow,
					'title'   => $name,
					'intro'   => $title,
					'image'   => null,
				),
			);
		}
		$heading = $sections ? $none : $eyebrow;
		if ( in_array( 'agent-bio', $types, true ) ) {
			$stats = array();
			if ( $listings ) {
				$stats[] = array(
					'value' => count( $listings ),
					'label' => $label( 'nav.listings' ),
				);
			}
			if ( $projects ) {
				$stats[] = array(
					'value' => count( $projects ),
					'label' => $label( 'nav.projects' ),
				);
			}
			$sections[] = array(
				'uid'     => 'profile',
				'type'    => 'agent-bio',
				'enabled' => true,
				'data'    => array(
					'eyebrow' => $heading,
					'title'   => $none,
					'name'    => $name,
					'role'    => $title,
					'body'    => $bio,
					'image'   => $portrait,
					'stats'   => $stats,
					'cta'     => isset( $contact['phoneHref'] ) ? array(
						'label' => $label( 'profileCall' ),
						'href'  => $contact['phoneHref'],
					) : null,
				),
			);
		} elseif ( in_array( 'about-split', $types, true ) ) {
			$points = array();
			foreach ( array( $title, $fal ? $label( 'falLicense' ) : null ) as $i => $point ) {
				if ( $point && '' !== $point['en'] . $point['ar'] ) {
					$points[] = array( 'text' => 1 === $i ? array( 'en' => $point['en'] . ' ' . $fal, 'ar' => $point['ar'] . ' ' . $fal ) : $point );
				}
			}
			if ( isset( $contact['email'] ) ) {
				$points[] = array( 'text' => array( 'en' => $contact['email'], 'ar' => $contact['email'] ) );
			}
			$cta        = isset( $contact['whatsappHref'] )
				? array(
					'label' => $label( 'askWhatsapp' ),
					'href'  => $contact['whatsappHref'],
				)
				: ( isset( $contact['phoneHref'] ) ? array(
					'label' => $label( 'profileCall' ),
					'href'  => $contact['phoneHref'],
				) : null );
			$sections[] = array(
				'uid'     => 'profile',
				'type'    => 'about-split',
				'enabled' => true,
				'data'    => array(
					'eyebrow'   => $heading,
					'title'     => $sections ? ( '' !== $title['en'] . $title['ar'] ? $title : $eyebrow ) : $name,
					'body'      => '' !== $bio['en'] . $bio['ar'] ? $bio : $title,
					'image'     => $portrait,
					'points'    => $points,
					'cta'       => $cta,
					'imageSide' => 'end',
				),
			);
		} else {
			return null;
		}
		if ( $listings && in_array( 'listings-grid', $types, true ) ) {
			$sections[] = array(
				'uid'     => 'profile-listings',
				'type'    => 'listings-grid',
				'enabled' => true,
				'data'    => array(
					'eyebrow' => array(
						'en' => '',
						'ar' => '',
					),
					'intro'   => array(
						'en' => '',
						'ar' => '',
					),
					'title'   => $label( 'profileListings', array( 'name' => $name ) ),
					'source'  => array(
						'ids'   => $listings,
						'limit' => count( $listings ),
					),
					'filters' => false,
					'layout'  => 'grid',
				),
			);
		}
		if ( $projects && in_array( 'projects-grid', $types, true ) ) {
			$sections[] = array(
				'uid'     => 'profile-projects',
				'type'    => 'projects-grid',
				'enabled' => true,
				'data'    => array(
					'eyebrow' => array(
						'en' => '',
						'ar' => '',
					),
					'intro'   => array(
						'en' => '',
						'ar' => '',
					),
					'title'  => $label( 'profileProjects', array( 'name' => $name ) ),
					'source' => array(
						'ids'   => $projects,
						'limit' => count( $projects ),
					),
					'layout' => 'grid',
				),
			);
		}

		$summary = array();
		foreach ( array( 'en', 'ar' ) as $l ) {
			$text          = '' !== $bio[ $l ] ? $bio[ $l ] : $title[ $l ];
			$summary[ $l ] = '' !== $text ? wp_html_excerpt( preg_replace( '/\s+/', ' ', $text ), 160, '…' ) : $eyebrow[ $l ] . ' · ' . $name[ $l ];
		}
		$person = array(
			'@context' => 'https://schema.org',
			'@type'    => 'agent' === $kind ? 'RealEstateAgent' : 'Organization',
			'name'     => $name[ $lang ],
			'url'      => home_url( self::url( $user, $lang ) ),
		);
		if ( '' !== $photo ) {
			$person['image'] = Settings::media_url( $photo );
		}
		if ( isset( $contact['phone'] ) ) {
			$person['telephone'] = $contact['phone'];
		}
		if ( isset( $contact['email'] ) ) {
			$person['email'] = $contact['email'];
		}
		return array(
			'key'      => 'profile',
			'path'     => trim( $path, '/' ),
			'project'  => null,
			'property' => null,
			'agent'    => null,
			'conf'     => array(
				'sections' => $sections,
				'seo'      => array_filter(
					array(
						'title'       => $name,
						'description' => $summary,
						'ogImage'     => '' !== $photo ? $photo : null,
					)
				),
			),
			'person'   => array(
				'contact'  => $contact,
				'licenses' => $fal ? array( 'fal' => $fal ) : null,
				'profile'  => array(
					'photo' => Settings::media_url( $portrait ),
					'title' => $title[ $lang ],
					'bio'   => $bio[ $lang ],
				),
			),
			'jsonLd'   => $person,
		);
	}

	/**
	 * Every public profile's address in every language, for the sitemap.
	 *
	 * @return string[]
	 */
	public static function urls(): array {
		$urls  = array();
		$users = get_users(
			array(
				'role__in'   => array_keys( self::ROLES ),
				'meta_key'   => self::META_PUBLIC, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
				'meta_value' => '1', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_value
				'number'     => 1000,
			)
		);
		foreach ( $users as $user ) {
			if ( self::is_public( $user ) ) {
				foreach ( Settings::languages() as $lang ) {
					$urls[] = home_url( self::url( $user, $lang ) );
				}
			}
		}
		return $urls;
	}

	/**
	 * The design's UI strings by language.
	 *
	 * @return array<string, array<string, string>>
	 */
	private static function strings(): array {
		$file = DEALSTATE_DIST . '/designs/' . Theme::design() . '/strings.json';
		return is_readable( $file ) ? (array) json_decode( (string) file_get_contents( $file ), true ) : array();
	}
}
