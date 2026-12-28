<?php
/**
 * The bilingual editors for listings and projects in wp-admin.
 *
 * @package DealState
 */

namespace DealState\Content;

use DealState\Theme;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Meta boxes with English and Arabic side by side. A save goes through Input → Validate → Store: content the
 * site could not show stays a draft, and the editor lists what to fix.
 */
final class Admin {
	const NONCE  = 'dsb_content_nonce';
	const ERRORS = '_dsb_errors';

	/**
	 * Parsed forms waiting for save_post, by post id.
	 *
	 * @var array<int, array{type: string, item: array, errors: string[]}>
	 */
	private static $pending = array();

	/** Hooks. */
	public static function boot(): void {
		if ( ! is_admin() ) {
			return;
		}
		add_action( 'add_meta_boxes_' . Model::PROPERTY, array( self::class, 'property_boxes' ) );
		add_action( 'add_meta_boxes_' . Model::PROJECT, array( self::class, 'project_boxes' ) );
		add_action( 'add_meta_boxes_' . Model::AGENT, array( self::class, 'agent_boxes' ) );
		add_action( 'add_meta_boxes_' . Model::COUNTRY, array( self::class, 'country_boxes' ) );
		add_action( 'add_meta_boxes_' . Model::DESTINATION, array( self::class, 'destination_boxes' ) );
		add_action( 'add_meta_boxes_' . Model::INSIGHT, array( self::class, 'insight_boxes' ) );
		add_filter( 'wp_insert_post_data', array( self::class, 'before_save' ), 10, 2 );
		add_action( 'save_post_' . Model::PROPERTY, array( self::class, 'after_save' ), 10, 2 );
		add_action( 'save_post_' . Model::PROJECT, array( self::class, 'after_save' ), 10, 2 );
		add_action( 'save_post_' . Model::AGENT, array( self::class, 'after_save' ), 10, 2 );
		add_action( 'save_post_' . Model::COUNTRY, array( self::class, 'after_save' ), 10, 2 );
		add_action( 'save_post_' . Model::DESTINATION, array( self::class, 'after_save' ), 10, 2 );
		add_action( 'save_post_' . Model::INSIGHT, array( self::class, 'after_save' ), 10, 2 );
		add_action( 'admin_notices', array( self::class, 'notices' ) );
		add_filter( 'redirect_post_location', array( self::class, 'redirect' ), 10, 2 );
		add_action( 'pre_get_posts', array( self::class, 'hide_units' ) );
		add_action( 'admin_enqueue_scripts', array( self::class, 'assets' ) );
	}

	/**
	 * Scripts and styles on the editors.
	 *
	 * @param string $hook Admin page.
	 */
	public static function assets( $hook ): void {
		$screen = get_current_screen();
		if ( ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) || ! $screen || ! in_array( $screen->post_type, array( Model::PROPERTY, Model::PROJECT, Model::AGENT, Model::COUNTRY, Model::DESTINATION, Model::INSIGHT ), true ) ) {
			return;
		}
		wp_enqueue_media();
		wp_enqueue_style( 'dealstate-admin', get_theme_file_uri( 'assets/admin.css' ), array(), DEALSTATE_VERSION );
		wp_enqueue_script( 'dealstate-admin', get_theme_file_uri( 'assets/admin.js' ), array( 'jquery' ), DEALSTATE_VERSION, true );
		wp_localize_script(
			'dealstate-admin',
			'dsbAdmin',
			array(
				'choose' => __( 'Choose', 'dealstate' ),
				'use'    => __( 'Use', 'dealstate' ),
			)
		);
	}

	/**
	 * Listing boxes, or a pointer to the project for a unit.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function property_boxes( $post ): void {
		if ( Store::is_unit( $post->ID ) ) {
			add_meta_box( 'dsb-unit', __( 'Project unit', 'dealstate' ), array( self::class, 'unit_box' ), null, 'normal', 'high' );
			return;
		}
		add_meta_box( 'dsb-listing', __( 'Listing', 'dealstate' ), array( self::class, 'listing_box' ), null, 'normal', 'high' );
		add_meta_box( 'dsb-listing-media', __( 'Photos, plans and video', 'dealstate' ), array( self::class, 'listing_media_box' ), null, 'normal', 'default' );
	}

	/** Project boxes. */
	public static function project_boxes(): void {
		add_meta_box( 'dsb-project', __( 'Project', 'dealstate' ), array( self::class, 'project_box' ), null, 'normal', 'high' );
		add_meta_box( 'dsb-units', __( 'Unit types and units', 'dealstate' ), array( self::class, 'units_box' ), null, 'normal', 'default' );
		add_meta_box( 'dsb-plans', __( 'Payment plans, progress and brochures', 'dealstate' ), array( self::class, 'plans_box' ), null, 'normal', 'default' );
		add_meta_box( 'dsb-masterplan', __( 'Masterplan', 'dealstate' ), array( self::class, 'masterplan_box' ), null, 'normal', 'default' );
	}

	/**
	 * A unit is edited in its project.
	 *
	 * @param \WP_Post $post Unit post.
	 */
	public static function unit_box( $post ): void {
		$project = (int) get_post_meta( $post->ID, Model::UNIT_OF, true );
		echo '<p>' . esc_html__( 'This unit belongs to a project. Edit it, with the project\'s other units, on the project\'s page.', 'dealstate' ) . '</p>';
		if ( $project && current_user_can( 'edit_post', $project ) ) {
			printf( '<p><a class="button" href="%s">%s</a></p>', esc_url( (string) get_edit_post_link( $project ) ), esc_html( get_the_title( $project ) ) );
		}
	}

	/**
	 * The listing being edited, as saved (defaults for a new one).
	 *
	 * @param \WP_Post $post Post.
	 * @return array
	 */
	private static function listing( $post ): array {
		if ( 'auto-draft' === $post->post_status || ! metadata_exists( 'post', $post->ID, Model::META_TITLE ) ) {
			return array(
				'slug'        => '',
				'title'       => array(
					'en' => '',
					'ar' => '',
				),
				'description' => array(
					'en' => '',
					'ar' => '',
				),
				'purpose'     => 'sale',
				'rent_period' => null,
				'type'        => 'apartment',
				'status'      => 'available',
				'price_sar'   => '',
				'city'        => array(
					'en' => '',
					'ar' => '',
				),
				'district'    => array(
					'en' => '',
					'ar' => '',
				),
				'bedrooms'    => 0,
				'bathrooms'   => 0,
				'area_sqm'    => '',
				'features'    => array(),
				'gallery'     => array(),
				'floorplans'  => array(),
				'featured'    => false,
			);
		}
		return Store::property( $post );
	}

	/**
	 * The listing's fields.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function listing_box( $post ): void {
		$p = self::listing( $post );
		wp_nonce_field( 'dsb_save_' . $post->ID, self::NONCE );
		echo '<input type="hidden" name="dsb_form" value="' . esc_attr( Model::PROPERTY ) . '">';
		echo '<div class="dsb-form">';
		self::text_pair( 'dsb[title]', __( 'Title', 'dealstate' ), $p['title'], false, 150, true );
		self::text_pair( 'dsb[description]', __( 'Description', 'dealstate' ), $p['description'], true, 5000 );
		echo '<div class="dsb-grid">';
		self::select(
			'dsb[purpose]',
			__( 'Purpose', 'dealstate' ),
			$p['purpose'],
			array(
				'sale' => __( 'For sale · للبيع', 'dealstate' ),
				'rent' => __( 'For rent · للإيجار', 'dealstate' ),
			)
		);
		self::select(
			'dsb[rent_period]',
			__( 'Rent period', 'dealstate' ),
			(string) $p['rent_period'],
			array(
				''        => __( '— (sale)', 'dealstate' ),
				'yearly'  => __( 'Yearly · سنوي', 'dealstate' ),
				'monthly' => __( 'Monthly · شهري', 'dealstate' ),
			)
		);
		$types = array();
		foreach ( Model::TYPES as $key => $names ) {
			$types[ $key ] = $names[0] . ' · ' . $names[1];
		}
		self::select( 'dsb[type]', __( 'Type', 'dealstate' ), $p['type'], $types );
		self::select(
			'dsb[status]',
			__( 'Status', 'dealstate' ),
			$p['status'],
			array(
				'available' => __( 'Available · متاح', 'dealstate' ),
				'reserved'  => __( 'Reserved · محجوز', 'dealstate' ),
				'sold'      => __( 'Sold · مباع', 'dealstate' ),
				'rented'    => __( 'Rented · مؤجر', 'dealstate' ),
			)
		);
		self::input( 'dsb[price_sar]', __( 'Price (SAR)', 'dealstate' ), $p['price_sar'], array( 'inputmode' => 'decimal' ) );
		self::input( 'dsb[area_sqm]', __( 'Area (m²)', 'dealstate' ), $p['area_sqm'], array( 'inputmode' => 'decimal' ) );
		self::input( 'dsb[land_area_sqm]', __( 'Land area (m²)', 'dealstate' ), $p['land_area_sqm'] ?? '', array( 'inputmode' => 'decimal' ) );
		foreach (
			array(
				'bedrooms'        => __( 'Bedrooms', 'dealstate' ),
				'bathrooms'       => __( 'Bathrooms', 'dealstate' ),
				'rooms'           => __( 'Rooms', 'dealstate' ),
				'master_bedrooms' => __( 'Master bedrooms', 'dealstate' ),
				'garage'          => __( 'Parking spaces', 'dealstate' ),
				'driver_room'     => __( 'Driver rooms', 'dealstate' ),
			) as $key => $label
		) {
			self::input( "dsb[$key]", $label, $p[ $key ] ?? '', array( 'inputmode' => 'numeric' ) );
		}
		self::select(
			'dsb[near_park]',
			__( 'Near a park', 'dealstate' ),
			isset( $p['near_park'] ) ? ( $p['near_park'] ? '1' : '0' ) : '',
			array(
				''  => __( 'Not stated', 'dealstate' ),
				'1' => __( 'Yes · نعم', 'dealstate' ),
				'0' => __( 'No · لا', 'dealstate' ),
			)
		);
		echo '</div>';
		self::text_pair( 'dsb[city]', __( 'City', 'dealstate' ), $p['city'], false, 80 );
		self::text_pair( 'dsb[district]', __( 'District', 'dealstate' ), $p['district'], false, 80 );
		echo '<div class="dsb-grid">';
		self::input( 'dsb[geo]', __( 'Map position (latitude, longitude)', 'dealstate' ), isset( $p['geo'] ) ? wp_json_encode( $p['geo']['lat'] ) . ', ' . wp_json_encode( $p['geo']['lng'] ) : '' );
		$projects = array( '' => __( '— None', 'dealstate' ) );
		foreach ( get_posts( array( 'post_type' => Model::PROJECT, 'post_status' => 'any', 'posts_per_page' => -1, 'orderby' => 'title', 'order' => 'ASC' ) ) as $project ) {
			if ( $project->post_name ) {
				$projects[ $project->post_name ] = $project->post_title;
			}
		}
		self::select( 'dsb[project]', __( 'In project', 'dealstate' ), $p['project'] ?? '', $projects );
		$agents = array( '' => __( '— None', 'dealstate' ) );
		foreach ( get_posts( array( 'post_type' => Model::AGENT, 'post_status' => 'any', 'posts_per_page' => -1, 'orderby' => 'title', 'order' => 'ASC' ) ) as $agent ) {
			if ( $agent->post_name ) {
				$agents[ $agent->post_name ] = $agent->post_title;
			}
		}
		self::select( 'dsb[agent]', __( 'Agent (profile page)', 'dealstate' ), $p['agent'] ?? '', $agents );
		self::input( 'dsb[slug]', __( 'Address (slug)', 'dealstate' ), $p['slug'], array( 'placeholder' => __( 'From the English title', 'dealstate' ) ) );
		echo '<label class="dsb-check"><input type="checkbox" name="dsb[featured]" value="1"' . checked( $p['featured'], true, false ) . '> ' . esc_html__( 'Featured', 'dealstate' ) . '</label>';
		echo '</div>';
		self::keys_field( 'dsb[features]', 'dsb[features_extra]', __( 'Features', 'dealstate' ), $p['features'], 'feature.' );
		echo '</div>';
	}

	/**
	 * The listing's media.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function listing_media_box( $post ): void {
		$p = self::listing( $post );
		echo '<div class="dsb-form">';
		self::media_list( 'dsb[gallery]', __( 'Photos (the first is the cover)', 'dealstate' ), $p['gallery'] );
		self::media_list( 'dsb[floorplans]', __( 'Floor plans', 'dealstate' ), $p['floorplans'] );
		echo '<div class="dsb-grid">';
		self::input( 'dsb[video]', __( 'Video link (https)', 'dealstate' ), $p['video'] ?? '', array( 'type' => 'url' ) );
		echo '</div></div>';
	}

	/**
	 * The project being edited, as saved (defaults for a new one).
	 *
	 * @param \WP_Post $post Post.
	 * @return array
	 */
	private static function project( $post ): array {
		$empty = array(
			'en' => '',
			'ar' => '',
		);
		if ( 'auto-draft' === $post->post_status || ! metadata_exists( 'post', $post->ID, Model::PROJECT_FIELDS['name'] ) ) {
			return array(
				'slug'         => '',
				'name'         => $empty,
				'summary'      => $empty,
				'description'  => $empty,
				'status'       => 'off-plan',
				'city'         => $empty,
				'district'     => $empty,
				'cover'        => '',
				'gallery'      => array(),
				'unitTypes'    => array(),
				'units'        => array(),
				'paymentPlans' => array(),
				'progress'     => array(),
				'brochures'    => array(),
				'amenities'    => array(),
			);
		}
		return Store::project( $post, 'any' );
	}

	/**
	 * The project's main fields.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function project_box( $post ): void {
		$p = self::project( $post );
		wp_nonce_field( 'dsb_save_' . $post->ID, self::NONCE );
		echo '<input type="hidden" name="dsb_form" value="' . esc_attr( Model::PROJECT ) . '">';
		echo '<div class="dsb-form">';
		self::text_pair( 'dsb[name]', __( 'Name', 'dealstate' ), $p['name'], false, 100, true );
		self::text_pair( 'dsb[summary]', __( 'Summary', 'dealstate' ), $p['summary'], true, 300 );
		self::text_pair( 'dsb[description]', __( 'Description', 'dealstate' ), $p['description'], true, 5000 );
		echo '<div class="dsb-grid">';
		self::select(
			'dsb[status]',
			__( 'Stage', 'dealstate' ),
			$p['status'],
			array(
				'off-plan'           => __( 'Off plan · على الخارطة', 'dealstate' ),
				'launching'          => __( 'Launching · إطلاق', 'dealstate' ),
				'under-construction' => __( 'Under construction · تحت الإنشاء', 'dealstate' ),
				'delivered'          => __( 'Delivered · مكتمل', 'dealstate' ),
			)
		);
		self::input( 'dsb[handover]', __( 'Handover (2027-06 or 2027-Q2)', 'dealstate' ), $p['handover'] ?? '' );
		self::input( 'dsb[starting_price_sar]', __( 'Starting price (SAR)', 'dealstate' ), $p['starting_price_sar'] ?? '', array( 'inputmode' => 'decimal' ) );
		self::input( 'dsb[geo]', __( 'Map position (latitude, longitude)', 'dealstate' ), isset( $p['geo'] ) ? wp_json_encode( $p['geo']['lat'] ) . ', ' . wp_json_encode( $p['geo']['lng'] ) : '' );
		self::input( 'dsb[slug]', __( 'Address (slug)', 'dealstate' ), $p['slug'], array( 'placeholder' => __( 'From the English name', 'dealstate' ) ) );
		echo '</div>';
		self::text_pair( 'dsb[city]', __( 'City', 'dealstate' ), $p['city'], false, 80 );
		self::text_pair( 'dsb[district]', __( 'District', 'dealstate' ), $p['district'], false, 80 );
		self::media_single( 'dsb[cover]', __( 'Cover image', 'dealstate' ), $p['cover'] );
		self::media_list( 'dsb[gallery]', __( 'Gallery', 'dealstate' ), $p['gallery'] );
		self::keys_field( 'dsb[amenities]', 'dsb[amenities_extra]', __( 'Amenities', 'dealstate' ), $p['amenities'], 'amenity.' );
		echo '</div>';
	}

	/**
	 * Unit types and units.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function units_box( $post ): void {
		$p = self::project( $post );
		echo '<div class="dsb-form">';
		echo '<h4>' . esc_html__( 'Unit types', 'dealstate' ) . '</h4>';
		self::repeater(
			'unitTypes',
			array( __( 'Key', 'dealstate' ), __( 'Name (English)', 'dealstate' ), __( 'الاسم (عربي)', 'dealstate' ), __( 'Bedrooms', 'dealstate' ), __( 'Floor plan', 'dealstate' ) ),
			$p['unitTypes'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[id]', $row['id'] ?? '', array( 'placeholder' => '2br' ) );
				self::cell_input( $n . '[label][en]', $row['label']['en'] ?? '' );
				self::cell_input( $n . '[label][ar]', $row['label']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
				self::cell_input( $n . '[bedrooms]', $row['bedrooms'] ?? '', array( 'inputmode' => 'numeric', 'class' => 'small-text' ) );
				echo '<td>';
				self::media_single( $n . '[floorplan]', '', $row['floorplan'] ?? '' );
				echo '</td>';
			}
		);
		echo '<h4>' . esc_html__( 'Units', 'dealstate' ) . '</h4>';
		echo '<p class="description">' . esc_html__( 'Each unit is sent to the ERP as its own property. The type is one of the keys above.', 'dealstate' ) . '</p>';
		self::repeater(
			'units',
			array( __( 'Unit number', 'dealstate' ), __( 'Type', 'dealstate' ), __( 'Floor', 'dealstate' ), __( 'Area (m²)', 'dealstate' ), __( 'Price (SAR)', 'dealstate' ), __( 'Status', 'dealstate' ), __( 'Floor plan', 'dealstate' ) ),
			$p['units'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[id]', $row['id'] ?? '', array( 'class' => 'small-text' ) );
				self::cell_input( $n . '[type]', $row['type'] ?? '', array( 'class' => 'small-text' ) );
				self::cell_input( $n . '[floor]', $row['floor'] ?? '', array( 'inputmode' => 'numeric', 'class' => 'small-text' ) );
				self::cell_input( $n . '[area_sqm]', $row['area_sqm'] ?? '', array( 'inputmode' => 'decimal', 'class' => 'small-text' ) );
				self::cell_input( $n . '[price_sar]', $row['price_sar'] ?? '', array( 'inputmode' => 'decimal' ) );
				echo '<td>';
				self::select(
					$n . '[status]',
					'',
					$row['status'] ?? 'available',
					array(
						'available' => __( 'Available · متاح', 'dealstate' ),
						'reserved'  => __( 'Reserved · محجوز', 'dealstate' ),
						'sold'      => __( 'Sold · مباع', 'dealstate' ),
					)
				);
				echo '</td><td>';
				self::media_single( $n . '[floorplan]', '', $row['floorplan'] ?? '' );
				echo '</td>';
			}
		);
		echo '</div>';
	}

	/**
	 * Payment plans, construction progress and brochures.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function plans_box( $post ): void {
		$p = self::project( $post );
		echo '<div class="dsb-form">';
		echo '<h4>' . esc_html__( 'Payment plans', 'dealstate' ) . '</h4>';
		echo '<p class="description">' . esc_html__( 'One milestone per line: percent | English | Arabic, e.g. "10 | On booking | عند الحجز". The percentages add up to 100.', 'dealstate' ) . '</p>';
		self::repeater(
			'paymentPlans',
			array( __( 'Name (English)', 'dealstate' ), __( 'الاسم (عربي)', 'dealstate' ), __( 'Milestones', 'dealstate' ) ),
			$p['paymentPlans'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[name][en]', $row['name']['en'] ?? '' );
				self::cell_input( $n . '[name][ar]', $row['name']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
				printf( '<td><textarea name="%s" rows="4" class="large-text code">%s</textarea></td>', esc_attr( $n . '[milestones]' ), esc_textarea( Input::milestones_text( $row['milestones'] ?? array() ) ) );
			}
		);
		echo '<h4>' . esc_html__( 'Construction progress', 'dealstate' ) . '</h4>';
		self::repeater(
			'progress',
			array( __( 'Date (2026-09 or 2026-Q3)', 'dealstate' ), __( 'Percent', 'dealstate' ), __( 'Caption (English)', 'dealstate' ), __( 'الوصف (عربي)', 'dealstate' ), __( 'Photos', 'dealstate' ) ),
			$p['progress'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[date]', $row['date'] ?? '', array( 'class' => 'small-text' ) );
				self::cell_input( $n . '[percent]', $row['percent'] ?? '', array( 'inputmode' => 'decimal', 'class' => 'small-text' ) );
				self::cell_input( $n . '[caption][en]', $row['caption']['en'] ?? '' );
				self::cell_input( $n . '[caption][ar]', $row['caption']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
				echo '<td>';
				self::media_list( $n . '[media]', '', $row['media'] ?? array() );
				echo '</td>';
			}
		);
		echo '<h4>' . esc_html__( 'Brochures', 'dealstate' ) . '</h4>';
		self::repeater(
			'brochures',
			array( __( 'Label (English)', 'dealstate' ), __( 'العنوان (عربي)', 'dealstate' ), __( 'English file', 'dealstate' ), __( 'الملف العربي', 'dealstate' ), __( 'Ask for contact details first', 'dealstate' ) ),
			$p['brochures'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[label][en]', $row['label']['en'] ?? '' );
				self::cell_input( $n . '[label][ar]', $row['label']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
				foreach ( array( 'en', 'ar' ) as $lang ) {
					echo '<td>';
					self::media_single( $n . "[file][$lang]", '', $row['file'][ $lang ] ?? '', 'file' );
					echo '</td>';
				}
				printf( '<td><input type="checkbox" name="%s" value="1"%s></td>', esc_attr( $n . '[gated]' ), checked( $row['gated'] ?? true, true, false ) );
			}
		);
		echo '</div>';
	}

	/**
	 * The masterplan image and its unit zones.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function masterplan_box( $post ): void {
		$p = self::project( $post );
		echo '<div class="dsb-form">';
		self::media_single( 'dsb[masterplan][image]', __( 'Masterplan image', 'dealstate' ), $p['masterplan']['image'] ?? '' );
		printf(
			'<p><label for="dsb-zones">%s</label><br><textarea id="dsb-zones" name="dsb[masterplan][zones]" rows="6" class="large-text code">%s</textarea><span class="description">%s</span></p>',
			esc_html__( 'Zones', 'dealstate' ),
			esc_textarea( Input::zones_text( $p['masterplan']['zones'] ?? array() ) ),
			esc_html__( 'One unit per line: the unit number, then the outline as "x,y" points in percent of the image, e.g. "A-101 10,10 30,10 30,25 10,25".', 'dealstate' )
		);
		echo '</div>';
	}

	/**
	 * The agent editor's boxes.
	 */
	public static function agent_boxes(): void {
		add_meta_box( 'dsb-agent', __( 'Agent profile', 'dealstate' ), array( self::class, 'agent_box' ), null, 'normal', 'high' );
		add_meta_box( 'dsb-agent-areas', __( 'Neighbourhoods they cover', 'dealstate' ), array( self::class, 'agent_areas_box' ), null, 'normal', 'default' );
	}

	/**
	 * The agent being edited, or an empty one.
	 *
	 * @param \WP_Post $post Post.
	 * @return array
	 */
	private static function agent( $post ): array {
		if ( 'auto-draft' === $post->post_status || ! metadata_exists( 'post', $post->ID, Model::AGENT_FIELDS['name'] ) ) {
			$empty = array(
				'en' => '',
				'ar' => '',
			);
			return array(
				'slug'  => '',
				'name'  => $empty,
				'role'  => $empty,
				'bio'   => $empty,
				'photo' => '',
				'areas' => array(),
			);
		}
		return Store::agent( $post );
	}

	/**
	 * The agent's details: shown on their profile page at /<lang>/agents/<slug>/.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function agent_box( $post ): void {
		$a     = self::agent( $post );
		$empty = array(
			'en' => '',
			'ar' => '',
		);
		wp_nonce_field( 'dsb_save_' . $post->ID, self::NONCE );
		echo '<input type="hidden" name="dsb_form" value="' . esc_attr( Model::AGENT ) . '">';
		echo '<div class="dsb-form">';
		self::text_pair( 'dsb[name]', __( 'Name', 'dealstate' ), $a['name'], false, 80, true );
		self::text_pair( 'dsb[role]', __( 'Role', 'dealstate' ), $a['role'], false, 80, true );
		self::text_pair( 'dsb[region]', __( 'Licensed region or city', 'dealstate' ), $a['region'] ?? $empty, false, 80 );
		self::text_pair( 'dsb[languages]', __( 'Languages', 'dealstate' ), $a['languages'] ?? $empty, false, 120 );
		self::text_pair( 'dsb[bio]', __( 'Biography', 'dealstate' ), $a['bio'], true, 3000, true );
		self::media_single( 'dsb[photo]', __( 'Portrait', 'dealstate' ), $a['photo'] );
		echo '<div class="dsb-grid">';
		self::input( 'dsb[fal]', __( 'FAL licence (REGA, 10 digits)', 'dealstate' ), $a['fal'] ?? '', array( 'inputmode' => 'numeric', 'dir' => 'ltr' ) );
		self::input( 'dsb[phone]', __( 'Phone', 'dealstate' ), $a['phone'] ?? '', array( 'type' => 'tel', 'placeholder' => '+9665…', 'dir' => 'ltr' ) );
		self::input( 'dsb[whatsapp]', __( 'WhatsApp', 'dealstate' ), $a['whatsapp'] ?? '', array( 'type' => 'tel', 'placeholder' => '+9665…', 'dir' => 'ltr' ) );
		self::input( 'dsb[email]', __( 'Email', 'dealstate' ), $a['email'] ?? '', array( 'type' => 'email', 'dir' => 'ltr' ) );
		self::input( 'dsb[years]', __( 'Years in the market', 'dealstate' ), $a['years'] ?? '', array( 'inputmode' => 'numeric' ) );
		self::input( 'dsb[closed_sar]', __( 'Closed volume (SAR)', 'dealstate' ), $a['closed_sar'] ?? '', array( 'inputmode' => 'decimal' ) );
		self::input( 'dsb[response_minutes]', __( 'Usual reply time (minutes)', 'dealstate' ), $a['response_minutes'] ?? '', array( 'inputmode' => 'numeric' ) );
		self::input( 'dsb[slug]', __( 'Address (slug)', 'dealstate' ), $a['slug'], array( 'placeholder' => __( 'From the English name', 'dealstate' ) ) );
		echo '</div>';
		echo '<p class="description">' . esc_html__( 'Their active listings come from the listings that name this agent (Listing → Agent).', 'dealstate' ) . '</p>';
		echo '</div>';
	}

	/**
	 * The neighbourhoods on the agent's profile (each links to the listings there).
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function agent_areas_box( $post ): void {
		$a = self::agent( $post );
		echo '<div class="dsb-form">';
		self::repeater(
			'areas',
			array( __( 'District (English)', 'dealstate' ), __( 'الحي (عربي)', 'dealstate' ), __( 'City (English)', 'dealstate' ), __( 'المدينة (عربي)', 'dealstate' ), __( 'Photo', 'dealstate' ) ),
			$a['areas'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[name][en]', $row['name']['en'] ?? '' );
				self::cell_input( $n . '[name][ar]', $row['name']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
				self::cell_input( $n . '[city][en]', $row['city']['en'] ?? '' );
				self::cell_input( $n . '[city][ar]', $row['city']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
				echo '<td>';
				self::media_single( $n . '[image]', '', $row['image'] ?? '' );
				echo '</td>';
			}
		);
		echo '<p class="description">' . esc_html__( 'Use the district names of your listings: the count and the link follow them.', 'dealstate' ) . '</p>';
		echo '</div>';
	}

	/**
	 * The country editor's boxes.
	 */
	public static function country_boxes(): void {
		add_meta_box( 'dsb-country', __( 'Country page', 'dealstate' ), array( self::class, 'country_box' ), null, 'normal', 'high' );
		add_meta_box( 'dsb-country-cities', __( 'Cities covered', 'dealstate' ), array( self::class, 'country_cities_box' ), null, 'normal', 'default' );
	}

	/**
	 * The country being edited, or an empty one.
	 *
	 * @param \WP_Post $post Post.
	 * @return array
	 */
	private static function country( $post ): array {
		if ( 'auto-draft' === $post->post_status || ! metadata_exists( 'post', $post->ID, Model::COUNTRY_FIELDS['name'] ) ) {
			$empty = array(
				'en' => '',
				'ar' => '',
			);
			return array(
				'slug'    => '',
				'name'    => $empty,
				'summary' => $empty,
				'image'   => '',
				'cities'  => array(),
				'geo'     => array(
					'lat' => '',
					'lng' => '',
				),
			);
		}
		return Store::country( $post );
	}

	/**
	 * The country's details: shown on its page at /<lang>/countries/<slug>/ and as a pin on the design's map.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function country_box( $post ): void {
		$c     = self::country( $post );
		$empty = array(
			'en' => '',
			'ar' => '',
		);
		wp_nonce_field( 'dsb_save_' . $post->ID, self::NONCE );
		echo '<input type="hidden" name="dsb_form" value="' . esc_attr( Model::COUNTRY ) . '">';
		echo '<div class="dsb-form">';
		self::text_pair( 'dsb[name]', __( 'Name', 'dealstate' ), $c['name'], false, 80, true );
		self::text_pair( 'dsb[tagline]', __( 'Tagline', 'dealstate' ), $c['tagline'] ?? $empty, false, 160 );
		self::text_pair( 'dsb[summary]', __( 'Summary', 'dealstate' ), $c['summary'], true, 3000, true );
		self::media_single( 'dsb[image]', __( 'Picture', 'dealstate' ), $c['image'] );
		echo '<div class="dsb-grid">';
		self::input( 'dsb[lat]', __( 'Map pin latitude', 'dealstate' ), $c['geo']['lat'], array( 'inputmode' => 'decimal', 'dir' => 'ltr', 'placeholder' => '24.71' ) );
		self::input( 'dsb[lng]', __( 'Map pin longitude', 'dealstate' ), $c['geo']['lng'], array( 'inputmode' => 'decimal', 'dir' => 'ltr', 'placeholder' => '46.68' ) );
		self::input( 'dsb[slug]', __( 'Address (slug)', 'dealstate' ), $c['slug'], array( 'placeholder' => __( 'From the English name', 'dealstate' ) ) );
		echo '</div>';
		echo '</div>';
	}

	/**
	 * The cities the country covers: its page lists the listings and projects in them.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function country_cities_box( $post ): void {
		$c = self::country( $post );
		echo '<div class="dsb-form">';
		self::repeater(
			'cities',
			array( __( 'City (English)', 'dealstate' ), __( 'المدينة (عربي)', 'dealstate' ) ),
			$c['cities'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[name][en]', $row['name']['en'] ?? '' );
				self::cell_input( $n . '[name][ar]', $row['name']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
			}
		);
		echo '<p class="description">' . esc_html__( 'Use the city names of your listings and projects: the page shows the ones in these cities.', 'dealstate' ) . '</p>';
		echo '</div>';
	}

	/**
	 * The destination editor's boxes.
	 */
	public static function destination_boxes(): void {
		add_meta_box( 'dsb-destination', __( 'Destination page', 'dealstate' ), array( self::class, 'destination_box' ), null, 'normal', 'high' );
		add_meta_box( 'dsb-destination-cities', __( 'Cities covered', 'dealstate' ), array( self::class, 'destination_cities_box' ), null, 'normal', 'default' );
	}

	/**
	 * The insight editor's box.
	 */
	public static function insight_boxes(): void {
		add_meta_box( 'dsb-insight', __( 'Article', 'dealstate' ), array( self::class, 'insight_box' ), null, 'normal', 'high' );
	}

	/**
	 * The destination or insight being edited, or an empty one.
	 *
	 * @param string   $type Post type.
	 * @param \WP_Post $post Post.
	 * @return array
	 */
	private static function entry( string $type, $post ): array {
		$spec = Model::ENTRIES[ $type ];
		if ( 'auto-draft' === $post->post_status || ! metadata_exists( 'post', $post->ID, $spec['fields'][ $spec['title'] ] ) ) {
			$empty = array(
				'en' => '',
				'ar' => '',
			);
			$item  = array(
				'slug'  => '',
				'image' => '',
			);
			foreach ( $spec['texts'] as $key ) {
				$item[ $key ] = $empty;
			}
			return Model::DESTINATION === $type
				? $item + array(
					'gallery' => array(),
					'cities'  => array(),
					'geo'     => array(
						'lat' => '',
						'lng' => '',
					),
				)
				: $item + array( 'date' => gmdate( 'Y-m-d' ) );
		}
		$item = Store::entry( $type, $post );
		foreach ( $spec['texts'] as $key ) {
			$item[ $key ] = $item[ $key ] ?? array(
				'en' => '',
				'ar' => '',
			);
		}
		return $item;
	}

	/**
	 * A destination's details: its page at /<lang>/destinations/<slug>/, its card and its map pin.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function destination_box( $post ): void {
		$d = self::entry( Model::DESTINATION, $post );
		wp_nonce_field( 'dsb_save_' . $post->ID, self::NONCE );
		echo '<input type="hidden" name="dsb_form" value="' . esc_attr( Model::DESTINATION ) . '">';
		echo '<div class="dsb-form">';
		self::text_pair( 'dsb[name]', __( 'Name', 'dealstate' ), $d['name'], false, 80, true );
		self::text_pair( 'dsb[category]', __( 'Category (e.g. Beach & lake)', 'dealstate' ), $d['category'], false, 60, true );
		self::text_pair( 'dsb[tagline]', __( 'Tagline', 'dealstate' ), $d['tagline'], false, 160 );
		self::text_pair( 'dsb[summary]', __( 'Summary', 'dealstate' ), $d['summary'], true, 3000, true );
		self::media_single( 'dsb[image]', __( 'Picture', 'dealstate' ), $d['image'] );
		self::media_list( 'dsb[gallery]', __( 'More pictures', 'dealstate' ), $d['gallery'] );
		echo '<div class="dsb-grid">';
		self::input( 'dsb[lat]', __( 'Map pin latitude', 'dealstate' ), $d['geo']['lat'], array( 'inputmode' => 'decimal', 'dir' => 'ltr', 'placeholder' => '18.22' ) );
		self::input( 'dsb[lng]', __( 'Map pin longitude', 'dealstate' ), $d['geo']['lng'], array( 'inputmode' => 'decimal', 'dir' => 'ltr', 'placeholder' => '42.50' ) );
		self::input( 'dsb[slug]', __( 'Address (slug)', 'dealstate' ), $d['slug'], array( 'placeholder' => __( 'From the English name', 'dealstate' ) ) );
		echo '</div>';
		echo '</div>';
	}

	/**
	 * The cities a destination covers: its page lists the projects and listings in them.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function destination_cities_box( $post ): void {
		$d = self::entry( Model::DESTINATION, $post );
		echo '<div class="dsb-form">';
		self::repeater(
			'cities',
			array( __( 'City (English)', 'dealstate' ), __( 'المدينة (عربي)', 'dealstate' ) ),
			$d['cities'],
			static function ( string $n, array $row ): void {
				self::cell_input( $n . '[name][en]', $row['name']['en'] ?? '' );
				self::cell_input( $n . '[name][ar]', $row['name']['ar'] ?? '', array( 'dir' => 'rtl', 'lang' => 'ar' ) );
			}
		);
		echo '<p class="description">' . esc_html__( 'Use the city names of your projects and listings: the page shows the ones in these cities.', 'dealstate' ) . '</p>';
		echo '</div>';
	}

	/**
	 * An insight (article): its card and its page at /<lang>/insights/<slug>/.
	 *
	 * @param \WP_Post $post Post.
	 */
	public static function insight_box( $post ): void {
		$i = self::entry( Model::INSIGHT, $post );
		wp_nonce_field( 'dsb_save_' . $post->ID, self::NONCE );
		echo '<input type="hidden" name="dsb_form" value="' . esc_attr( Model::INSIGHT ) . '">';
		echo '<div class="dsb-form">';
		self::text_pair( 'dsb[title]', __( 'Title', 'dealstate' ), $i['title'], false, 160, true );
		self::text_pair( 'dsb[category]', __( 'Category (e.g. Market update)', 'dealstate' ), $i['category'], false, 60, true );
		self::text_pair( 'dsb[excerpt]', __( 'Excerpt', 'dealstate' ), $i['excerpt'], true, 400, true );
		self::text_pair( 'dsb[body]', __( 'Article (a blank line starts a paragraph)', 'dealstate' ), $i['body'], true, 20000, true );
		self::text_pair( 'dsb[author]', __( 'Author', 'dealstate' ), $i['author'], false, 80 );
		self::media_single( 'dsb[image]', __( 'Picture', 'dealstate' ), $i['image'] );
		echo '<div class="dsb-grid">';
		self::input( 'dsb[date]', __( 'Date', 'dealstate' ), $i['date'], array( 'type' => 'date', 'dir' => 'ltr' ) );
		self::input( 'dsb[slug]', __( 'Address (slug)', 'dealstate' ), $i['slug'], array( 'placeholder' => __( 'From the English title', 'dealstate' ) ) );
		echo '</div>';
		echo '</div>';
	}

	/**
	 * Before WordPress writes the post: parse and check the form, and set the title, slug and status from it.
	 *
	 * @param array $data    Slashed post fields.
	 * @param array $postarr Raw post fields.
	 * @return array
	 */
	public static function before_save( $data, $postarr ) {
		$id   = (int) ( $postarr['ID'] ?? 0 );
		$type = $data['post_type'] ?? '';
		// Only the post of the submitted form: units written while a project saves are not it.
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified just below.
		if ( ! $id || ! isset( $_POST['dsb_form'], $_POST['post_ID'], $_POST[ self::NONCE ], $_POST['dsb'] ) || (int) $_POST['post_ID'] !== $id || $_POST['dsb_form'] !== $type ) {
			return $data;
		}
		if ( ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST[ self::NONCE ] ) ), 'dsb_save_' . $id ) || ! current_user_can( 'edit_post', $id ) ) {
			return $data;
		}
		if ( wp_is_post_autosave( $id ) || wp_is_post_revision( $id ) || in_array( $data['post_status'], array( 'auto-draft', 'trash', 'inherit' ), true ) ) {
			return $data;
		}
		// Each value is sanitised by Input for its field.
		$form = (array) wp_unslash( $_POST['dsb'] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		// phpcs:enable
		$project = Model::PROJECT === $type;
		$agent   = Model::AGENT === $type;
		$country = Model::COUNTRY === $type;
		$place   = Model::DESTINATION === $type;
		$story   = Model::INSIGHT === $type;
		$entry   = $place || $story;
		if ( $entry ) {
			$item = $place ? Input::destination( $form ) : Input::insight( $form );
		} else {
			$item = $project ? Input::project( $form ) : ( $agent ? Input::agent( $form ) : ( $country ? Input::country( $form ) : Input::property( $form ) ) );
		}
		$text    = $project || $agent || $country || $place ? $item['name'] : $item['title'];
		$main    = Store::main_text( $text );
		if ( '' === $item['slug'] ) {
			$item['slug'] = sanitize_title( '' !== $text['en'] ? $text['en'] : $main );
			if ( '' === $item['slug'] || ! preg_match( Validate::SLUG, $item['slug'] ) ) {
				$item['slug'] = ( $entry ? ( $place ? 'destination-' : 'insight-' ) : ( $project ? 'project-' : ( $agent ? 'agent-' : ( $country ? 'country-' : 'property-' ) ) ) ) . $id;
			}
		}
		if ( $entry ) {
			$errors = $place ? Validate::destination( $item ) : Validate::insight( $item );
		} else {
			$errors = $project ? Validate::project( $item ) : ( $agent ? Validate::agent( $item ) : ( $country ? Validate::country( $item ) : Validate::property( $item ) ) );
		}
		if ( ! $project && ! $agent && ! $country && ! $entry && isset( $item['project'] ) && ! get_page_by_path( $item['project'], OBJECT, Model::PROJECT ) ) {
			$errors[] = 'project: ' . __( 'No project has this address.', 'dealstate' );
		}
		if ( ! $project && ! $agent && ! $country && ! $entry && isset( $item['agent'] ) && ! get_page_by_path( $item['agent'], OBJECT, Model::AGENT ) ) {
			$errors[] = 'agent: ' . __( 'No agent has this address.', 'dealstate' );
		}
		if ( $errors && in_array( $data['post_status'], array( 'publish', 'future', 'private' ), true ) ) {
			$data['post_status'] = 'draft';
		}
		$data['post_title'] = wp_slash( '' !== $main ? $main : $item['slug'] );
		$data['post_name']  = wp_unique_post_slug( $item['slug'], $id, $data['post_status'], $type, 0 );
		$item['slug']       = $data['post_name'];
		self::$pending[ $id ] = array(
			'type'   => $type,
			'item'   => $item,
			'errors' => $errors,
		);
		return $data;
	}

	/**
	 * After WordPress writes the post: store the fields (and a project's units).
	 *
	 * @param int      $post_id Post.
	 * @param \WP_Post $post    Post.
	 */
	public static function after_save( $post_id, $post ): void {
		$pending = self::$pending[ $post_id ] ?? null;
		if ( ! $pending || $pending['type'] !== $post->post_type ) {
			return;
		}
		unset( self::$pending[ $post_id ] );
		if ( Model::PROJECT === $post->post_type ) {
			Store::project_meta( $post_id, $pending['item'], $post->post_status );
		} elseif ( Model::AGENT === $post->post_type ) {
			Store::agent_meta( $post_id, $pending['item'] );
		} elseif ( Model::COUNTRY === $post->post_type ) {
			Store::country_meta( $post_id, $pending['item'] );
		} elseif ( isset( Model::ENTRIES[ $post->post_type ] ) ) {
			Store::entry_meta( $post->post_type, $post_id, $pending['item'] );
		} else {
			Store::property_meta( $post_id, $pending['item'] );
		}
		if ( $pending['errors'] ) {
			update_post_meta( $post_id, self::ERRORS, $pending['errors'] );
		} else {
			delete_post_meta( $post_id, self::ERRORS );
		}
	}

	/**
	 * Says why a post stayed a draft.
	 */
	public static function notices(): void {
		$screen = get_current_screen();
		$post   = get_post();
		if ( ! $screen || 'post' !== $screen->base || ! $post || ! in_array( $post->post_type, array( Model::PROPERTY, Model::PROJECT, Model::AGENT, Model::COUNTRY, Model::DESTINATION, Model::INSIGHT ), true ) ) {
			return;
		}
		$errors = (array) get_post_meta( $post->ID, self::ERRORS, true );
		$errors = array_filter( $errors );
		if ( ! $errors ) {
			return;
		}
		echo '<div class="notice notice-error dsb-errors"><p><strong>' . esc_html__( 'Saved as a draft. Fix these to publish:', 'dealstate' ) . '</strong></p><ul>';
		foreach ( $errors as $error ) {
			echo '<li>' . esc_html( (string) $error ) . '</li>';
		}
		echo '</ul></div>';
	}

	/**
	 * "Draft saved" instead of "Published" when the checks kept a post a draft.
	 *
	 * @param string $location Redirect.
	 * @param int    $post_id  Post.
	 * @return string
	 */
	public static function redirect( $location, $post_id ) {
		if ( get_post_meta( (int) $post_id, self::ERRORS, true ) && 'draft' === get_post_status( (int) $post_id ) ) {
			return add_query_arg( 'message', 10, $location );
		}
		return $location;
	}

	/**
	 * The properties list shows listings; units are listed in their projects.
	 *
	 * @param \WP_Query $query Query.
	 */
	public static function hide_units( $query ): void {
		if ( ! $query->is_main_query() || Model::PROPERTY !== $query->get( 'post_type' ) ) {
			return;
		}
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || 'edit' !== $screen->base ) {
			return;
		}
		$meta   = (array) $query->get( 'meta_query' );
		$meta[] = array(
			'key'     => Model::UNIT_OF,
			'compare' => 'NOT EXISTS',
		);
		$query->set( 'meta_query', $meta );
	}

	/**
	 * English and Arabic inputs side by side.
	 *
	 * @param string $name      Field name.
	 * @param string $label     Label.
	 * @param array  $value     {en, ar}.
	 * @param bool   $multiline Textarea.
	 * @param int    $max       Longest text.
	 * @param bool   $required  At least one language.
	 */
	private static function text_pair( string $name, string $label, array $value, bool $multiline, int $max, bool $required = false ): void {
		$id = 'dsb-' . sanitize_key( str_replace( array( '[', ']' ), '-', $name ) );
		echo '<fieldset class="dsb-pair"><legend>' . esc_html( $label ) . ( $required ? ' <span class="dsb-req">*</span>' : '' ) . '</legend>';
		foreach ( array(
			'en' => 'English',
			'ar' => 'العربية',
		) as $lang => $language ) {
			$field = $name . '[' . $lang . ']';
			$attrs = sprintf( 'id="%s" name="%s" lang="%s" dir="%s" maxlength="%d"', esc_attr( "$id-$lang" ), esc_attr( $field ), $lang, 'ar' === $lang ? 'rtl' : 'ltr', $max );
			echo '<div class="dsb-lang"><label for="' . esc_attr( "$id-$lang" ) . '">' . esc_html( $language ) . '</label>';
			if ( $multiline ) {
				echo '<textarea ' . $attrs . ' rows="' . ( $max > 300 ? 6 : 3 ) . '">' . esc_textarea( (string) ( $value[ $lang ] ?? '' ) ) . '</textarea>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
			} else {
				echo '<input type="text" ' . $attrs . ' value="' . esc_attr( (string) ( $value[ $lang ] ?? '' ) ) . '">'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
			}
			echo '</div>';
		}
		echo '</fieldset>';
	}

	/**
	 * Attributes as HTML.
	 *
	 * @param array $attrs Attributes.
	 * @return string
	 */
	private static function attrs( array $attrs ): string {
		$html = '';
		foreach ( $attrs as $key => $value ) {
			$html .= ' ' . esc_attr( $key ) . '="' . esc_attr( (string) $value ) . '"';
		}
		return $html;
	}

	/**
	 * A labelled input.
	 *
	 * @param string $name  Field name.
	 * @param string $label Label.
	 * @param mixed  $value Value.
	 * @param array  $attrs Attributes.
	 */
	private static function input( string $name, string $label, $value, array $attrs = array() ): void {
		$id = 'dsb-' . sanitize_key( str_replace( array( '[', ']' ), '-', $name ) );
		printf(
			'<p class="dsb-field"><label for="%s">%s</label><input id="%1$s" name="%s" value="%s"%s></p>',
			esc_attr( $id ),
			esc_html( $label ),
			esc_attr( $name ),
			esc_attr( (string) $value ),
			self::attrs( $attrs + array( 'type' => 'text' ) ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in attrs().
		);
	}

	/**
	 * An input in a repeater row.
	 *
	 * @param string $name  Field name.
	 * @param mixed  $value Value.
	 * @param array  $attrs Attributes.
	 */
	private static function cell_input( string $name, $value, array $attrs = array() ): void {
		printf( '<td><input name="%s" value="%s"%s></td>', esc_attr( $name ), esc_attr( (string) $value ), self::attrs( $attrs + array( 'type' => 'text' ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in attrs().
	}

	/**
	 * A select.
	 *
	 * @param string $name    Field name.
	 * @param string $label   Label (none in a table cell).
	 * @param string $value   Selected value.
	 * @param array  $options Value → text.
	 */
	private static function select( string $name, string $label, string $value, array $options ): void {
		$id   = 'dsb-' . sanitize_key( str_replace( array( '[', ']' ), '-', $name ) );
		$html = '';
		foreach ( $options as $key => $text ) {
			$html .= sprintf( '<option value="%s"%s>%s</option>', esc_attr( (string) $key ), selected( $value, (string) $key, false ), esc_html( $text ) );
		}
		if ( '' === $label ) {
			printf( '<select name="%s">%s</select>', esc_attr( $name ), $html ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
			return;
		}
		printf( '<p class="dsb-field"><label for="%s">%s</label><select id="%1$s" name="%s">%s</select></p>', esc_attr( $id ), esc_html( $label ), esc_attr( $name ), $html ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	}

	/**
	 * Feature or amenity keys: the design's named ones as checkboxes, others as a list.
	 *
	 * @param string   $name   Checkbox field name.
	 * @param string   $extra  Text field name.
	 * @param string   $label  Label.
	 * @param string[] $keys   Chosen keys.
	 * @param string   $prefix "feature." or "amenity.".
	 */
	private static function keys_field( string $name, string $extra, string $label, array $keys, string $prefix ): void {
		$strings = self::design_strings();
		$known   = array();
		foreach ( $strings['en'] ?? array() as $key => $text ) {
			if ( 0 === strpos( $key, $prefix ) ) {
				$known[ substr( $key, strlen( $prefix ) ) ] = $text . ' · ' . ( $strings['ar'][ $key ] ?? '' );
			}
		}
		echo '<fieldset class="dsb-keys"><legend>' . esc_html( $label ) . '</legend><div class="dsb-checks">';
		foreach ( $known as $key => $text ) {
			printf( '<label><input type="checkbox" name="%s[]" value="%s"%s> %s</label>', esc_attr( $name ), esc_attr( $key ), checked( in_array( $key, $keys, true ), true, false ), esc_html( $text ) );
		}
		$others = array_diff( $keys, array_keys( $known ) );
		printf(
			'</div><p class="dsb-field"><label for="%s">%s</label><input id="%1$s" type="text" name="%s" value="%s" class="regular-text code"></p></fieldset>',
			esc_attr( 'dsb-' . sanitize_key( $extra ) ),
			esc_html__( 'Other (lowercase keys, separated by commas)', 'dealstate' ),
			esc_attr( $extra ),
			esc_attr( implode( ', ', $others ) )
		);
	}

	/**
	 * The current design's texts (feature and amenity names).
	 *
	 * @return array
	 */
	private static function design_strings(): array {
		static $strings = null;
		if ( null === $strings ) {
			$file    = DEALSTATE_DIST . '/designs/' . Theme::design() . '/strings.json';
			$strings = is_readable( $file ) ? (array) json_decode( (string) file_get_contents( $file ), true ) : array();
		}
		return $strings;
	}

	/**
	 * A preview link for a media reference.
	 *
	 * @param string $ref Reference.
	 * @return string URL, or "" when there is nothing to show.
	 */
	public static function media_preview( string $ref ): string {
		if ( preg_match( '/^wp:(\d+)$/', $ref, $m ) ) {
			$url = wp_attachment_is_image( (int) $m[1] ) ? wp_get_attachment_image_url( (int) $m[1], 'thumbnail' ) : wp_mime_type_icon( (int) $m[1] );
			return (string) $url;
		}
		if ( 0 === strpos( $ref, 'media/' ) ) {
			// A demo's file, shipped with its design: the active design's first, else the design whose demo has it.
			$designs = array_unique( array_merge( array( Theme::design() ), Theme::designs() ) );
			foreach ( $designs as $design ) {
				if ( is_file( DEALSTATE_DIST . '/designs/' . $design . '/demo/' . $ref ) ) {
					return get_theme_file_uri( 'dist/designs/' . $design . '/demo/' . $ref );
				}
			}
			return '';
		}
		return $ref;
	}

	/**
	 * One image or file from the media library.
	 *
	 * @param string $name  Field name.
	 * @param string $label Label (none in a table cell).
	 * @param string $ref   Reference.
	 * @param string $kind  "image" or "file".
	 */
	public static function media_single( string $name, string $label, string $ref, string $kind = 'image' ): void {
		echo '<div class="dsb-media" data-multiple="0" data-kind="' . esc_attr( $kind ) . '">';
		if ( '' !== $label ) {
			echo '<span class="dsb-media-label">' . esc_html( $label ) . '</span>';
		}
		printf( '<input type="hidden" name="%s" value="%s">', esc_attr( $name ), esc_attr( $ref ) );
		echo '<span class="dsb-thumbs">';
		if ( '' !== $ref ) {
			self::thumb( $ref );
		}
		echo '</span> <button type="button" class="button dsb-media-pick">' . esc_html__( 'Choose', 'dealstate' ) . '</button>';
		echo ' <button type="button" class="button-link dsb-media-clear">' . esc_html__( 'Remove', 'dealstate' ) . '</button></div>';
	}

	/**
	 * A list of images from the media library.
	 *
	 * @param string   $name  Field name.
	 * @param string   $label Label (none in a table cell).
	 * @param string[] $refs  References.
	 */
	private static function media_list( string $name, string $label, array $refs ): void {
		echo '<div class="dsb-media" data-multiple="1" data-kind="image">';
		if ( '' !== $label ) {
			echo '<span class="dsb-media-label">' . esc_html( $label ) . '</span>';
		}
		printf( '<input type="hidden" name="%s" value="%s">', esc_attr( $name ), esc_attr( (string) wp_json_encode( array_values( $refs ) ) ) );
		echo '<span class="dsb-thumbs">';
		foreach ( $refs as $ref ) {
			self::thumb( (string) $ref );
		}
		echo '</span> <button type="button" class="button dsb-media-pick">' . esc_html__( 'Add', 'dealstate' ) . '</button>';
		echo ' <button type="button" class="button-link dsb-media-clear">' . esc_html__( 'Remove all', 'dealstate' ) . '</button></div>';
	}

	/**
	 * A thumbnail of a reference (removable in lists).
	 *
	 * @param string $ref Reference.
	 */
	private static function thumb( string $ref ): void {
		$url = self::media_preview( $ref );
		printf(
			'<span class="dsb-thumb" data-ref="%s" title="%1$s">%s<button type="button" class="dsb-thumb-remove" aria-label="%s">×</button></span>',
			esc_attr( $ref ),
			'' !== $url ? '<img src="' . esc_url( $url ) . '" alt="">' : '',
			esc_attr__( 'Remove', 'dealstate' )
		);
	}

	/**
	 * A row's cells, each field named after its column (a table cell has no <label> of its own).
	 *
	 * @param callable $cells   Renders the cells.
	 * @param string   $prefix  Name prefix.
	 * @param array    $row     Row.
	 * @param string[] $headers Column headings.
	 * @return string
	 */
	private static function labelled_cells( callable $cells, string $prefix, array $row, array $headers ): string {
		ob_start();
		$cells( $prefix, $row );
		$parts = explode( '<td', (string) ob_get_clean() );
		foreach ( $parts as $column => &$part ) {
			if ( 0 === $column || ! isset( $headers[ $column - 1 ] ) ) {
				continue;
			}
			$label = esc_attr( $headers[ $column - 1 ] );
			$part  = (string) preg_replace( '/<(input|select|textarea)\b(?![^>]*\baria-label=)(?![^>]*type="hidden")/', '<$1 aria-label="' . $label . '"', $part );
		}
		unset( $part );
		return implode( '<td', $parts );
	}

	/**
	 * Rows that can be added and removed; a <template> holds the empty row ("__i__" becomes a fresh index).
	 *
	 * @param string   $key     Field under dsb[].
	 * @param string[] $headers Column headings.
	 * @param array    $rows    Rows.
	 * @param callable $cells   Renders a row's cells: (name prefix, row).
	 */
	private static function repeater( string $key, array $headers, array $rows, callable $cells ): void {
		echo '<div class="dsb-repeater" data-next="' . count( $rows ) . '"><table class="widefat striped"><thead><tr>';
		foreach ( $headers as $header ) {
			echo '<th scope="col">' . esc_html( $header ) . '</th>';
		}
		echo '<th><span class="screen-reader-text">' . esc_html__( 'Remove', 'dealstate' ) . '</span></th></tr></thead><tbody>';
		foreach ( array_values( $rows ) as $i => $row ) {
			echo '<tr>';
			echo self::labelled_cells( $cells, "dsb[$key][$i]", (array) $row, $headers ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the cells escape their values; labels escaped in labelled_cells().
			echo '<td><button type="button" class="button-link dsb-row-remove">' . esc_html__( 'Remove', 'dealstate' ) . '</button></td></tr>';
		}
		echo '</tbody></table><template><tr>';
		echo self::labelled_cells( $cells, "dsb[$key][__i__]", array(), $headers ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- as above.
		echo '<td><button type="button" class="button-link dsb-row-remove">' . esc_html__( 'Remove', 'dealstate' ) . '</button></td></tr></template>';
		echo '<p><button type="button" class="button dsb-row-add">' . esc_html__( 'Add a row', 'dealstate' ) . '</button></p></div>';
	}
}
