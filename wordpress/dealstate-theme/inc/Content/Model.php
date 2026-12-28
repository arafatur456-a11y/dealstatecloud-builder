<?php
/**
 * The theme's content types: listings and project units (`property`, as livix-saas reads them) and projects.
 *
 * @package DealState
 */

namespace DealState\Content;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Post types, taxonomies and meta keys.
 *
 * Listings use the post type, taxonomies and Houzez-style meta keys livix-saas reads (rest-briefs.php
 * livix_saas_property_record, erp-push.php livix_saas_erp_property_record), so the plugin sends them to the ERP
 * unchanged. A project's units are `property` posts too (marked with UNIT_OF), so the ERP receives them as
 * properties, as it does from a static site. Texts in both languages are kept in `_dsb_*` meta; the post title
 * holds the site's main language.
 */
final class Model {
	const PROPERTY = 'property';
	const PROJECT  = 'dsb_project';
	const AGENT    = 'dsb_agent';

	const TAX_CITY     = 'property_city';
	const TAX_DISTRICT = 'property_area';
	const TAX_TYPE     = 'property_type';
	const TAX_PURPOSE  = 'property_status';
	const TAX_FEATURE  = 'property_feature';

	/** Term meta with a term's name in each language (the term name itself is the English one). */
	const TERM_EN = 'dsb_name_en';
	const TERM_AR = 'dsb_name_ar';

	/** Listing numbers, under the keys livix-saas looks for first. */
	const META_PRICE           = 'fave_property_price';
	const META_BEDROOMS        = 'fave_property_bedrooms';
	const META_BATHROOMS       = 'fave_property_bathrooms';
	const META_SIZE            = 'fave_property_size';
	const META_LAND            = 'fave_property_land';
	const META_GARAGE          = 'fave_property_garage';
	const META_ROOMS           = 'fave_property_rooms';
	const META_MASTER_BEDROOMS = 'fave_property_master_bedrooms';
	const META_DRIVER_ROOM     = 'fave_property_driver_room';
	const META_NEAR_PARK       = 'fave_near_park';
	const META_FEATURED        = 'fave_featured';
	const META_VIDEO           = 'fave_video_url';
	const META_LOCATION        = 'fave_property_location';

	/** The theme's own fields. */
	const META_TITLE       = '_dsb_title';
	const META_DESCRIPTION = '_dsb_description';
	const META_STATUS      = '_dsb_status';
	const META_RENT_PERIOD = '_dsb_rent_period';
	const META_GALLERY     = '_dsb_gallery';
	const META_FLOORPLANS  = '_dsb_floorplans';
	const META_PROJECT     = '_dsb_project';
	/** The listing's agent: an agent post's slug (content.agents). Profiles::META_AGENT is a user id. */
	const META_AGENT_SLUG = '_dsb_agent_slug';

	/** Units: the project post they belong to, and their own fields. */
	const UNIT_OF        = '_dsb_unit_of';
	const META_UNIT_ID   = '_dsb_unit_id';
	const META_UNIT_TYPE = '_dsb_unit_type';
	const META_FLOOR     = '_dsb_floor';
	const META_FLOORPLAN = '_dsb_floorplan';

	/** Project fields (texts in both languages; lists as arrays in the shapes of @dsb/schema). */
	const PROJECT_FIELDS = array(
		'name'               => '_dsb_name',
		'summary'            => '_dsb_summary',
		'description'        => '_dsb_description',
		'status'             => '_dsb_project_status',
		'geo'                => '_dsb_geo',
		'handover'           => '_dsb_handover',
		'cover'              => '_dsb_cover',
		'gallery'            => '_dsb_gallery',
		'starting_price_sar' => '_dsb_starting_price',
		'unitTypes'          => '_dsb_unit_types',
		'masterplan'         => '_dsb_masterplan',
		'paymentPlans'       => '_dsb_payment_plans',
		'progress'           => '_dsb_progress',
		'brochures'          => '_dsb_brochures',
		'amenities'          => '_dsb_amenities',
	);

	/**
	 * Agent fields (content.agents; texts in both languages, areas as an array in the @dsb/schema shape). One
	 * meta key each, so ACF or another plugin can map them (wordpress/ACF-MAPPING.md).
	 */
	const AGENT_FIELDS = array(
		'name'             => '_dsb_agent_name',
		'role'             => '_dsb_agent_role',
		'region'           => '_dsb_agent_region',
		'bio'              => '_dsb_agent_bio',
		'photo'            => '_dsb_agent_photo',
		'fal'              => '_dsb_agent_fal',
		'languages'        => '_dsb_agent_languages',
		'phone'            => '_dsb_agent_phone',
		'whatsapp'         => '_dsb_agent_whatsapp',
		'email'            => '_dsb_agent_email',
		'years'            => '_dsb_agent_years',
		'closed_sar'       => '_dsb_agent_closed',
		'response_minutes' => '_dsb_agent_response',
		'areas'            => '_dsb_agent_areas',
	);

	/** Agent fields that are texts in both languages. */
	const AGENT_TEXTS = array( 'name', 'role', 'region', 'bio', 'languages' );

	/** Agent fields that are numbers. */
	const AGENT_NUMBERS = array( 'years', 'closed_sar', 'response_minutes' );

	const COUNTRY = 'dsb_country';

	/**
	 * Country fields (content.countries): texts in both languages, cities as a list of texts and geo as
	 * {lat, lng}. One meta key each, so ACF or another plugin can map them.
	 */
	const COUNTRY_FIELDS = array(
		'name'    => '_dsb_country_name',
		'tagline' => '_dsb_country_tagline',
		'summary' => '_dsb_country_summary',
		'image'   => '_dsb_country_image',
		'cities'  => '_dsb_country_cities',
		'geo'     => '_dsb_country_geo',
	);

	/** Country fields that are texts in both languages. */
	const COUNTRY_TEXTS = array( 'name', 'tagline', 'summary' );

	const DESTINATION = 'dsb_destination';

	const INSIGHT = 'dsb_insight';

	/**
	 * Destinations (content.destinations) and insights (content.insights), one meta key per field: which fields
	 * are texts in both languages, which field titles the post, and the defaults a read fills in.
	 */
	const ENTRIES = array(
		self::DESTINATION => array(
			'collection' => 'destinations',
			'title'      => 'name',
			'fields'     => array(
				'name'     => '_dsb_destination_name',
				'category' => '_dsb_destination_category',
				'tagline'  => '_dsb_destination_tagline',
				'summary'  => '_dsb_destination_summary',
				'image'    => '_dsb_destination_image',
				'gallery'  => '_dsb_destination_gallery',
				'cities'   => '_dsb_destination_cities',
				'geo'      => '_dsb_destination_geo',
			),
			'texts'      => array( 'name', 'category', 'tagline', 'summary' ),
			'required'   => array( 'name', 'category', 'summary' ),
		),
		self::INSIGHT     => array(
			'collection' => 'insights',
			'title'      => 'title',
			'fields'     => array(
				'title'    => '_dsb_insight_title',
				'category' => '_dsb_insight_category',
				'date'     => '_dsb_insight_date',
				'excerpt'  => '_dsb_insight_excerpt',
				'body'     => '_dsb_insight_body',
				'image'    => '_dsb_insight_image',
				'author'   => '_dsb_insight_author',
			),
			'texts'      => array( 'title', 'category', 'excerpt', 'body', 'author' ),
			'required'   => array( 'title', 'category', 'excerpt', 'body' ),
		),
	);

	/** The property types the designs know, with their names (@dsb/schema PROPERTY_TYPES). */
	const TYPES = array(
		'apartment' => array( 'Apartment', 'شقة' ),
		'villa'     => array( 'Villa', 'فيلا' ),
		'townhouse' => array( 'Townhouse', 'تاون هاوس' ),
		'duplex'    => array( 'Duplex', 'دوبلكس' ),
		'penthouse' => array( 'Penthouse', 'بنتهاوس' ),
		'floor'     => array( 'Floor', 'دور' ),
		'land'      => array( 'Land', 'أرض' ),
		'building'  => array( 'Building', 'عمارة' ),
		'office'    => array( 'Office', 'مكتب' ),
		'shop'      => array( 'Shop', 'محل' ),
		'warehouse' => array( 'Warehouse', 'مستودع' ),
		'chalet'    => array( 'Chalet', 'شاليه' ),
		'farm'      => array( 'Farm', 'مزرعة' ),
	);

	/** Listing purposes as property_status terms (the Houzez convention). */
	const PURPOSES = array(
		'sale' => array( 'for-sale', 'For Sale', 'للبيع' ),
		'rent' => array( 'for-rent', 'For Rent', 'للإيجار' ),
	);

	const PROJECT_STATUSES = array( 'off-plan', 'launching', 'under-construction', 'delivered' );
	const LISTING_STATUSES = array( 'available', 'reserved', 'sold', 'rented' );
	const UNIT_STATUSES    = array( 'available', 'reserved', 'sold' );

	/**
	 * Registers the hooks.
	 */
	public static function boot(): void {
		add_action( 'init', array( self::class, 'register' ) );
		add_action( 'after_switch_theme', array( self::class, 'seed_terms' ) );
	}

	/**
	 * Post types and taxonomies. Another plugin that already registers `property` (a Houzez install) keeps its
	 * registration; the theme adds what is missing.
	 */
	public static function register(): void {
		$labels = static function ( string $one, string $many ): array {
			return array(
				'name'          => $many,
				'singular_name' => $one,
				'add_new_item'  => sprintf( /* translators: %s: item type */ __( 'Add %s', 'dealstate' ), $one ),
				'edit_item'     => sprintf( /* translators: %s: item type */ __( 'Edit %s', 'dealstate' ), $one ),
				'all_items'     => $many,
				'search_items'  => sprintf( /* translators: %s: item types */ __( 'Search %s', 'dealstate' ), $many ),
			);
		};
		if ( ! post_type_exists( self::PROPERTY ) ) {
			register_post_type(
				self::PROPERTY,
				array(
					'labels'        => $labels( __( 'Property', 'dealstate' ), __( 'Properties', 'dealstate' ) ),
					'public'        => true,
					'show_in_rest'  => false,
					'menu_icon'     => 'dashicons-building',
					'menu_position' => 21,
					'supports'      => array( 'thumbnail' ),
					'rewrite'       => array( 'slug' => 'properties' ),
					'has_archive'   => false,
				)
			);
		}
		register_post_type(
			self::PROJECT,
			array(
				'labels'        => $labels( __( 'Project', 'dealstate' ), __( 'Projects', 'dealstate' ) ),
				'public'        => true,
				'show_in_rest'  => false,
				'menu_icon'     => 'dashicons-admin-multisite',
				'menu_position' => 20,
				'supports'      => array( 'thumbnail' ),
				'rewrite'       => array( 'slug' => 'projects' ),
				'has_archive'   => false,
			)
		);
		register_post_type(
			self::AGENT,
			array(
				'labels'        => $labels( __( 'Agent', 'dealstate' ), __( 'Agents', 'dealstate' ) ),
				// Served at /<lang>/agents/<slug>/ by the router (the design's "agent" page), not by WordPress.
				'public'        => false,
				'show_ui'       => true,
				'show_in_rest'  => false,
				'menu_icon'     => 'dashicons-id',
				'menu_position' => 22,
				'supports'      => array( 'thumbnail' ),
				'rewrite'       => false,
				'has_archive'   => false,
			)
		);
		register_post_type(
			self::COUNTRY,
			array(
				'labels'        => $labels( __( 'Country', 'dealstate' ), __( 'Countries', 'dealstate' ) ),
				// Served at /<lang>/countries/<slug>/ by the router (the design's "country" page), not by WordPress.
				'public'        => false,
				'show_ui'       => true,
				'show_in_rest'  => false,
				'menu_icon'     => 'dashicons-admin-site-alt3',
				'menu_position' => 23,
				'supports'      => array( 'thumbnail' ),
				'rewrite'       => false,
				'has_archive'   => false,
			)
		);
		register_post_type(
			self::DESTINATION,
			array(
				'labels'        => $labels( __( 'Destination', 'dealstate' ), __( 'Destinations', 'dealstate' ) ),
				// Served at /<lang>/destinations/<slug>/ by the router (the design's "destination" page).
				'public'        => false,
				'show_ui'       => true,
				'show_in_rest'  => false,
				'menu_icon'     => 'dashicons-palmtree',
				'menu_position' => 24,
				'supports'      => array( 'thumbnail' ),
				'rewrite'       => false,
				'has_archive'   => false,
			)
		);
		register_post_type(
			self::INSIGHT,
			array(
				'labels'        => $labels( __( 'Insight', 'dealstate' ), __( 'Insights', 'dealstate' ) ),
				// Served at /<lang>/insights/<slug>/ by the router (the design's "insight" page).
				'public'        => false,
				'show_ui'       => true,
				'show_in_rest'  => false,
				'menu_icon'     => 'dashicons-media-document',
				'menu_position' => 25,
				'supports'      => array( 'thumbnail' ),
				'rewrite'       => false,
				'has_archive'   => false,
			)
		);
		$taxonomies = array(
			self::TAX_CITY     => array( __( 'City', 'dealstate' ), __( 'Cities', 'dealstate' ), array( self::PROPERTY, self::PROJECT ) ),
			self::TAX_DISTRICT => array( __( 'District', 'dealstate' ), __( 'Districts', 'dealstate' ), array( self::PROPERTY, self::PROJECT ) ),
			self::TAX_TYPE     => array( __( 'Property type', 'dealstate' ), __( 'Property types', 'dealstate' ), array( self::PROPERTY ) ),
			self::TAX_PURPOSE  => array( __( 'Purpose', 'dealstate' ), __( 'Purposes', 'dealstate' ), array( self::PROPERTY ) ),
			self::TAX_FEATURE  => array( __( 'Feature', 'dealstate' ), __( 'Features', 'dealstate' ), array( self::PROPERTY ) ),
		);
		foreach ( $taxonomies as $taxonomy => list( $one, $many, $types ) ) {
			if ( taxonomy_exists( $taxonomy ) ) {
				foreach ( $types as $type ) {
					register_taxonomy_for_object_type( $taxonomy, $type );
				}
				continue;
			}
			register_taxonomy(
				$taxonomy,
				$types,
				array(
					'labels'            => array(
						'name'          => $many,
						'singular_name' => $one,
					),
					'public'            => false,
					'show_ui'           => true,
					'show_in_rest'      => false,
					// The editors set city, district, type, purpose and features from their own fields.
					'meta_box_cb'       => false,
					'show_admin_column' => in_array( $taxonomy, array( self::TAX_CITY, self::TAX_TYPE ), true ),
					'hierarchical'      => false,
				)
			);
		}
	}

	/**
	 * The property types and purposes, with their Arabic names.
	 */
	public static function seed_terms(): void {
		self::register();
		foreach ( self::TYPES as $slug => list( $en, $ar ) ) {
			Terms::ensure( self::TAX_TYPE, $slug, $en, $ar );
		}
		foreach ( self::PURPOSES as list( $slug, $en, $ar ) ) {
			Terms::ensure( self::TAX_PURPOSE, $slug, $en, $ar );
		}
	}
}
