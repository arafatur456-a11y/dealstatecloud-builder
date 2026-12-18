<?php
/**
 * What livix-saas sends the ERP for the theme's listings and units: the Phase 1 record format.
 *
 * @package DealState
 */

namespace DealState\Content;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * The plugin reads Houzez-style meta and terms and sends one text per field. Through its
 * livix_saas_erp_property_record filter the theme replaces the texts with both languages ("Riyadh · الرياض"),
 * exactly as the platform does for static sites (apps/platform/lib/erp-records.ts), so the ERP matches client
 * requests the same way whichever way the site is published. Units are property posts of their own and become
 * records like a static site's units. The plugin's code is not copied or changed: only its documented filter
 * is used.
 */
final class ErpRecord {
	const STATUS_WORDS = array(
		'sale'         => 'For sale · للبيع',
		'rent'         => 'For rent · للإيجار',
		'ready'        => 'Ready · جاهز',
		'offPlan'      => 'Off plan · على الخارطة',
		'construction' => 'Under construction · تحت الإنشاء',
		'available'    => 'Available · متاح',
		'reserved'     => 'Reserved · محجوز',
		'sold'         => 'Sold · مباع',
		'rented'       => 'Rented · مؤجر',
	);

	const PROJECT_STAGE = array(
		'off-plan'           => 'offPlan',
		'launching'          => 'offPlan',
		'under-construction' => 'construction',
		'delivered'          => 'ready',
	);

	/** Hooks the plugin's record filters and keeps a project's units in step with the project. */
	public static function boot(): void {
		add_filter( 'livix_saas_erp_property_record', array( self::class, 'filter' ), 10, 2 );
		// The plugin's record for matching client briefs: the same texts, for the fields it has.
		add_filter(
			'livix_saas_property_record',
			static function ( $record, $post ) {
				$full = is_array( $record ) && $post instanceof \WP_Post ? self::record( $post ) : null;
				return $full ? array_merge( $record, array_intersect_key( $full, $record ) ) : $record;
			},
			10,
			2
		);
		add_action( 'transition_post_status', array( self::class, 'project_status' ), 10, 3 );
		add_action( 'before_delete_post', array( self::class, 'project_deleted' ), 5, 1 );
	}

	/**
	 * The plugin's filter.
	 *
	 * @param mixed $record The plugin's record.
	 * @param mixed $post   The property post.
	 * @return mixed
	 */
	public static function filter( $record, $post ) {
		if ( ! is_array( $record ) || ! $post instanceof \WP_Post ) {
			return $record;
		}
		$ours = self::record( $post );
		return $ours ? $ours : $record;
	}

	/**
	 * "Riyadh · الرياض", the main language first; one text when they are the same or one is empty.
	 *
	 * @param mixed  $text  {en, ar}.
	 * @param string $first Main language.
	 * @param int    $max   Longest text.
	 * @return string
	 */
	public static function both_languages( $text, string $first, int $max ): string {
		$text = Store::texts( $text );
		$a    = $text[ $first ];
		$b    = $text[ 'en' === $first ? 'ar' : 'en' ];
		return mb_substr( '' !== $a && '' !== $b && $a !== $b ? "$a · $b" : ( '' !== $a ? $a : $b ), 0, $max );
	}

	/**
	 * The Phase 1 record of a listing or unit the theme manages, or null for other posts.
	 *
	 * @param \WP_Post $post Property post.
	 * @return array|null
	 */
	public static function record( \WP_Post $post ): ?array {
		if ( Model::PROPERTY !== $post->post_type ) {
			return null;
		}
		$first      = Store::main_lang();
		$project_id = (int) get_post_meta( $post->ID, Model::UNIT_OF, true );
		if ( $project_id ) {
			return self::unit_record( $post, $project_id, $first );
		}
		if ( ! metadata_exists( 'post', $post->ID, Model::META_TITLE ) ) {
			return null; // A listing from before the theme (or another tool): the plugin's own record stays.
		}
		$p      = Store::property( $post );
		$record = array(
			'property_id'     => $p['property_id'],
			'property_title'  => self::both_languages( $p['title'], $first, 200 ),
			'price_sar'       => $p['price_sar'],
			'city'            => self::both_languages( $p['city'], $first, 80 ),
			'district'        => self::both_languages( $p['district'], $first, 80 ),
			'type'            => ucfirst( $p['type'] ) . ' · ' . ( Model::TYPES[ $p['type'] ][1] ?? $p['type'] ),
			'status'          => self::STATUS_WORDS[ $p['purpose'] ] . ' · ' . ( self::STATUS_WORDS[ $p['status'] ] ?? $p['status'] ),
			'bedrooms'        => $p['bedrooms'],
			'master_bedrooms' => $p['master_bedrooms'] ?? 0,
			'rooms'           => $p['rooms'] ?? 0,
			'bathrooms'       => $p['bathrooms'],
			'garage'          => $p['garage'] ?? 0,
			'driver_room'     => $p['driver_room'] ?? 0,
			'area_sqm'        => $p['area_sqm'],
			'land_area_sqm'   => $p['land_area_sqm'] ?? 0,
		);
		if ( isset( $p['near_park'] ) ) {
			$record['near_park'] = $p['near_park'];
		}
		$record['features'] = mb_substr( implode( ', ', $p['features'] ), 0, 1000 );
		$record['url']      = (string) get_permalink( $post );
		return $record;
	}

	/**
	 * A unit's record, from its project.
	 *
	 * @param \WP_Post $post       Unit post.
	 * @param int      $project_id Project post.
	 * @param string   $first      Main language.
	 * @return array|null
	 */
	private static function unit_record( \WP_Post $post, int $project_id, string $first ): ?array {
		$project = get_post( $project_id );
		if ( ! $project || Model::PROJECT !== $project->post_type ) {
			return null;
		}
		$p       = Store::project( $project, 'any' );
		$unit_id = (string) get_post_meta( $post->ID, Model::META_UNIT_ID, true );
		$unit    = null;
		foreach ( $p['units'] as $candidate ) {
			if ( $candidate['property_id'] === $post->ID ) {
				$unit = $candidate;
			}
		}
		if ( ! $unit ) {
			return null;
		}
		$type = null;
		foreach ( $p['unitTypes'] as $candidate ) {
			if ( ( $candidate['id'] ?? '' ) === $unit['type'] ) {
				$type = $candidate;
			}
		}
		$stage = self::STATUS_WORDS[ self::PROJECT_STAGE[ $p['status'] ] ?? 'offPlan' ];
		return array(
			'property_id'     => $post->ID,
			'property_title'  => mb_substr( self::both_languages( $p['name'], $first, 150 ) . ' – ' . $unit_id, 0, 200 ),
			'price_sar'       => $unit['price_sar'],
			'city'            => self::both_languages( $p['city'], $first, 80 ),
			'district'        => self::both_languages( $p['district'], $first, 80 ),
			'type'            => mb_substr( $type ? self::both_languages( $type['label'] ?? array(), $first, 120 ) : $unit['type'], 0, 120 ),
			'status'          => mb_substr( self::STATUS_WORDS['sale'] . ' · ' . $stage . ' · ' . self::STATUS_WORDS[ $unit['status'] ], 0, 120 ),
			'bedrooms'        => (int) ( $type['bedrooms'] ?? 0 ),
			'master_bedrooms' => 0,
			'rooms'           => 0,
			'bathrooms'       => 0,
			'garage'          => 0,
			'driver_room'     => 0,
			'area_sqm'        => $unit['area_sqm'],
			'land_area_sqm'   => 0,
			'features'        => mb_substr( implode( ', ', $p['amenities'] ), 0, 1000 ),
			'url'             => (string) get_permalink( $project ),
		);
	}

	/**
	 * Units follow their project's status (publishing, unpublishing or trashing a project does the same to its
	 * units, which tells the ERP through the plugin's own hooks).
	 *
	 * @param string   $new  New status.
	 * @param string   $old  Old status.
	 * @param \WP_Post $post Post.
	 */
	public static function project_status( $new, $old, $post ): void {
		if ( ! $post instanceof \WP_Post || Model::PROJECT !== $post->post_type || $new === $old || wp_is_post_revision( $post ) ) {
			return;
		}
		foreach ( Store::unit_posts( $post->ID, 'any' ) as $unit ) {
			if ( 'trash' === $new ) {
				wp_trash_post( $unit->ID );
			} elseif ( 'trash' === $unit->post_status ) {
				wp_untrash_post( $unit->ID );
				wp_update_post( array( 'ID' => $unit->ID, 'post_status' => in_array( $new, array( 'auto-draft', 'inherit' ), true ) ? 'draft' : $new ) );
			} elseif ( $unit->post_status !== $new && ! in_array( $new, array( 'auto-draft', 'inherit' ), true ) ) {
				wp_update_post( array( 'ID' => $unit->ID, 'post_status' => $new ) );
			}
		}
	}

	/**
	 * Deleting a project deletes its units.
	 *
	 * @param int $post_id Post.
	 */
	public static function project_deleted( $post_id ): void {
		if ( Model::PROJECT !== get_post_type( (int) $post_id ) ) {
			return;
		}
		foreach ( Store::unit_posts( (int) $post_id, 'any' ) as $unit ) {
			wp_delete_post( $unit->ID, true );
		}
	}
}
