<?php
/**
 * Listings and projects in WordPress ↔ the shapes of @dsb/schema (Property, Project, SiteContent).
 *
 * @package DealState
 */

namespace DealState\Content;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Writes listings and projects (with their units) as posts, and reads them back as the renderer's content.
 * The admin editors, the demo importer and the tests all go through here, so what is saved is what renders
 * and what livix-saas sends to the ERP. A listing's or unit's property_id is its post id.
 */
final class Store {
	/**
	 * The site's main language: post titles hold it (W3 makes it a site setting).
	 *
	 * @return string "ar" or "en".
	 */
	public static function main_lang(): string {
		return 'en' === get_theme_mod( 'dealstate_language', 'ar' ) ? 'en' : 'ar';
	}

	/**
	 * The text in the main language, else the other one.
	 *
	 * @param mixed $text {en, ar}.
	 * @return string
	 */
	public static function main_text( $text ): string {
		$text  = is_array( $text ) ? $text : array();
		$first = self::main_lang();
		$main  = trim( (string) ( $text[ $first ] ?? '' ) );
		return '' !== $main ? $main : trim( (string) ( $text[ 'ar' === $first ? 'en' : 'ar' ] ?? '' ) );
	}

	/**
	 * {en, ar} with both keys, trimmed.
	 *
	 * @param mixed $text Text.
	 * @return array{en: string, ar: string}
	 */
	public static function texts( $text ): array {
		$text = is_array( $text ) ? $text : array();
		return array(
			'en' => trim( (string) ( $text['en'] ?? '' ) ),
			'ar' => trim( (string) ( $text['ar'] ?? '' ) ),
		);
	}

	/**
	 * Saves a listing (Property shape; property_id is ignored).
	 *
	 * @param array  $p       Listing.
	 * @param int    $post_id Post to update, or 0 for a new one.
	 * @param string $status  Post status.
	 * @return int Post id.
	 * @throws \RuntimeException When WordPress refuses the post.
	 */
	public static function save_property( array $p, int $post_id = 0, string $status = 'publish' ): int {
		$id = self::save_post(
			array(
				'ID'          => $post_id,
				'post_type'   => Model::PROPERTY,
				'post_status' => $status,
				'post_title'  => self::main_text( $p['title'] ?? array() ),
				'post_name'   => (string) ( $p['slug'] ?? '' ),
				'menu_order'  => (int) ( $p['_order'] ?? 0 ),
			)
		);
		self::property_meta( $id, $p );
		return $id;
	}

	/**
	 * Saves a project and its units (Project shape). Units missing from $project['units'] are deleted.
	 *
	 * @param array  $project Project.
	 * @param int    $post_id Post to update, or 0 for a new one.
	 * @param string $status  Post status (units follow it).
	 * @return int Project post id.
	 */
	public static function save_project( array $project, int $post_id = 0, string $status = 'publish' ): int {
		$id = self::save_post(
			array(
				'ID'          => $post_id,
				'post_type'   => Model::PROJECT,
				'post_status' => $status,
				'post_title'  => self::main_text( $project['name'] ?? array() ),
				'post_name'   => (string) ( $project['slug'] ?? '' ),
				'menu_order'  => (int) ( $project['_order'] ?? 0 ),
			)
		);
		self::project_meta( $id, $project, $status );
		return $id;
	}

	/**
	 * Saves an agent (content.agents item).
	 *
	 * @param array  $agent   Agent.
	 * @param int    $post_id Post to update, or 0 for a new one.
	 * @param string $status  Post status.
	 * @return int Post id.
	 */
	public static function save_agent( array $agent, int $post_id = 0, string $status = 'publish' ): int {
		$id = self::save_post(
			array(
				'ID'          => $post_id,
				'post_type'   => Model::AGENT,
				'post_status' => $status,
				'post_title'  => self::main_text( $agent['name'] ?? array() ),
				'post_name'   => (string) ( $agent['slug'] ?? '' ),
				'menu_order'  => (int) ( $agent['_order'] ?? 0 ),
			)
		);
		self::agent_meta( $id, $agent );
		return $id;
	}

	/**
	 * Writes an agent's fields (the post itself is saved already).
	 *
	 * @param int   $id    Agent post.
	 * @param array $agent Agent.
	 */
	public static function agent_meta( int $id, array $agent ): void {
		foreach ( Model::AGENT_FIELDS as $key => $meta ) {
			$value = $agent[ $key ] ?? null;
			if ( in_array( $key, Model::AGENT_TEXTS, true ) && null !== $value ) {
				$value = self::texts( $value );
				$value = '' === implode( '', $value ) ? null : $value;
			}
			self::set_meta( $id, $meta, 'areas' === $key ? array_values( (array) $value ) : $value );
		}
		self::set_thumbnail( $id, (string) ( $agent['photo'] ?? '' ) );
	}

	/**
	 * Saves a country (content.countries item).
	 *
	 * @param array  $country Country.
	 * @param int    $post_id Post to update, or 0 for a new one.
	 * @param string $status  Post status.
	 * @return int Post id.
	 */
	public static function save_country( array $country, int $post_id = 0, string $status = 'publish' ): int {
		$id = self::save_post(
			array(
				'ID'          => $post_id,
				'post_type'   => Model::COUNTRY,
				'post_status' => $status,
				'post_title'  => self::main_text( $country['name'] ?? array() ),
				'post_name'   => (string) ( $country['slug'] ?? '' ),
				'menu_order'  => (int) ( $country['_order'] ?? 0 ),
			)
		);
		self::country_meta( $id, $country );
		return $id;
	}

	/**
	 * Writes a country's fields (the post itself is saved already).
	 *
	 * @param int   $id      Country post.
	 * @param array $country Country.
	 */
	public static function country_meta( int $id, array $country ): void {
		foreach ( Model::COUNTRY_FIELDS as $key => $meta ) {
			$value = $country[ $key ] ?? null;
			if ( in_array( $key, Model::COUNTRY_TEXTS, true ) && null !== $value ) {
				$value = self::texts( $value );
				$value = '' === implode( '', $value ) ? null : $value;
			} elseif ( 'cities' === $key ) {
				$value = array_values(
					array_map(
						static function ( $city ) {
							return array( 'name' => self::texts( $city['name'] ?? array() ) );
						},
						(array) $value
					)
				);
			} elseif ( 'geo' === $key && is_array( $value ) ) {
				$value = array(
					'lat' => (float) ( $value['lat'] ?? 0 ),
					'lng' => (float) ( $value['lng'] ?? 0 ),
				);
			}
			self::set_meta( $id, $meta, $value );
		}
		self::set_thumbnail( $id, (string) ( $country['image'] ?? '' ) );
	}

	/**
	 * Saves a destination or an insight (Model::ENTRIES).
	 *
	 * @param string $type    Post type.
	 * @param array  $item    Destination or insight.
	 * @param int    $post_id Post to update, or 0 for a new one.
	 * @param string $status  Post status.
	 * @return int Post id.
	 */
	public static function save_entry( string $type, array $item, int $post_id = 0, string $status = 'publish' ): int {
		$spec = Model::ENTRIES[ $type ];
		$id   = self::save_post(
			array(
				'ID'          => $post_id,
				'post_type'   => $type,
				'post_status' => $status,
				'post_title'  => self::main_text( $item[ $spec['title'] ] ?? array() ),
				'post_name'   => (string) ( $item['slug'] ?? '' ),
				'menu_order'  => (int) ( $item['_order'] ?? 0 ),
			)
		);
		self::entry_meta( $type, $id, $item );
		return $id;
	}

	/**
	 * Writes a destination's or an insight's fields (the post itself is saved already).
	 *
	 * @param string $type Post type.
	 * @param int    $id   Post.
	 * @param array  $item Destination or insight.
	 */
	public static function entry_meta( string $type, int $id, array $item ): void {
		$spec = Model::ENTRIES[ $type ];
		foreach ( $spec['fields'] as $key => $meta ) {
			$value = $item[ $key ] ?? null;
			if ( in_array( $key, $spec['texts'], true ) && null !== $value ) {
				$value = self::texts( $value );
				$value = '' === implode( '', $value ) ? null : $value;
			} elseif ( 'cities' === $key ) {
				$value = array_values(
					array_map(
						static function ( $city ) {
							return array( 'name' => self::texts( $city['name'] ?? array() ) );
						},
						(array) $value
					)
				);
			} elseif ( 'gallery' === $key ) {
				$value = array_values( array_map( 'strval', (array) $value ) );
			} elseif ( 'geo' === $key && is_array( $value ) ) {
				$value = array(
					'lat' => (float) ( $value['lat'] ?? 0 ),
					'lng' => (float) ( $value['lng'] ?? 0 ),
				);
			}
			self::set_meta( $id, $meta, $value );
		}
		self::set_thumbnail( $id, (string) ( $item['image'] ?? '' ) );
	}

	/**
	 * A destination or an insight as content.destinations / content.insights has it.
	 *
	 * @param string       $type Post type.
	 * @param \WP_Post|int $post Post.
	 * @return array
	 */
	public static function entry( string $type, $post ): array {
		$spec = Model::ENTRIES[ $type ];
		$post = get_post( $post );
		$id   = (int) $post->ID;
		$out  = array( 'slug' => $post->post_name );
		foreach ( $spec['fields'] as $key => $meta ) {
			if ( ! metadata_exists( 'post', $id, $meta ) ) {
				continue;
			}
			$value = get_post_meta( $id, $meta, true );
			if ( in_array( $key, $spec['texts'], true ) ) {
				$value = self::texts( $value );
			} elseif ( 'cities' === $key ) {
				$value = array_values(
					array_map(
						static function ( $city ) {
							return array( 'name' => self::texts( $city['name'] ?? array() ) );
						},
						(array) $value
					)
				);
			} elseif ( 'gallery' === $key ) {
				$value = array_values( array_map( 'strval', (array) $value ) );
			} elseif ( 'geo' === $key ) {
				$value = array(
					'lat' => self::number( $value['lat'] ?? 0 ),
					'lng' => self::number( $value['lng'] ?? 0 ),
				);
			} else {
				$value = (string) $value;
			}
			$out[ $key ] = $value;
		}
		foreach ( $spec['required'] as $key ) {
			$out[ $key ] = $out[ $key ] ?? self::texts( array() );
		}
		$out['image'] = $out['image'] ?? '';
		if ( Model::DESTINATION === $type ) {
			$out['gallery'] = $out['gallery'] ?? array();
			$out['cities']  = $out['cities'] ?? array();
			$out['geo']     = $out['geo'] ?? array(
				'lat' => 0,
				'lng' => 0,
			);
		} else {
			$out['date'] = $out['date'] ?? '';
		}
		return $out;
	}

	/**
	 * A destination as content.destinations has it.
	 *
	 * @param \WP_Post|int $post Post.
	 * @return array
	 */
	public static function destination( $post ): array {
		return self::entry( Model::DESTINATION, $post );
	}

	/**
	 * An insight as content.insights has it.
	 *
	 * @param \WP_Post|int $post Post.
	 * @return array
	 */
	public static function insight( $post ): array {
		return self::entry( Model::INSIGHT, $post );
	}

	/**
	 * A country as content.countries has it.
	 *
	 * @param \WP_Post|int $post Country post.
	 * @return array
	 */
	public static function country( $post ): array {
		$post = get_post( $post );
		$id   = (int) $post->ID;
		$out  = array( 'slug' => $post->post_name );
		foreach ( Model::COUNTRY_FIELDS as $key => $meta ) {
			if ( ! metadata_exists( 'post', $id, $meta ) ) {
				continue;
			}
			$value = get_post_meta( $id, $meta, true );
			if ( in_array( $key, Model::COUNTRY_TEXTS, true ) ) {
				$value = self::texts( $value );
			} elseif ( 'cities' === $key ) {
				$value = array_values(
					array_map(
						static function ( $city ) {
							return array( 'name' => self::texts( $city['name'] ?? array() ) );
						},
						(array) $value
					)
				);
			} elseif ( 'geo' === $key ) {
				$value = array(
					'lat' => self::number( $value['lat'] ?? 0 ),
					'lng' => self::number( $value['lng'] ?? 0 ),
				);
			} else {
				$value = (string) $value;
			}
			$out[ $key ] = $value;
		}
		foreach ( array( 'name', 'summary' ) as $key ) {
			$out[ $key ] = $out[ $key ] ?? self::texts( array() );
		}
		$out['image']  = $out['image'] ?? '';
		$out['cities'] = $out['cities'] ?? array();
		$out['geo']    = $out['geo'] ?? array(
			'lat' => 0,
			'lng' => 0,
		);
		return $out;
	}

	/**
	 * An agent as content.agents has it.
	 *
	 * @param \WP_Post|int $post Agent post.
	 * @return array
	 */
	public static function agent( $post ): array {
		$post = get_post( $post );
		$id   = (int) $post->ID;
		$out  = array( 'slug' => $post->post_name );
		foreach ( Model::AGENT_FIELDS as $key => $meta ) {
			if ( ! metadata_exists( 'post', $id, $meta ) ) {
				continue;
			}
			$value = get_post_meta( $id, $meta, true );
			if ( in_array( $key, Model::AGENT_TEXTS, true ) ) {
				$value = self::texts( $value );
			} elseif ( in_array( $key, Model::AGENT_NUMBERS, true ) ) {
				$value = self::number( $value );
			} elseif ( 'areas' === $key ) {
				$value = array_values( (array) $value );
			} else {
				$value = (string) $value;
			}
			$out[ $key ] = $value;
		}
		foreach ( array( 'name', 'role', 'bio' ) as $key ) {
			$out[ $key ] = $out[ $key ] ?? self::texts( array() );
		}
		$out['photo'] = $out['photo'] ?? '';
		$out['areas'] = $out['areas'] ?? array();
		return $out;
	}

	/**
	 * Writes a project's fields and units (the post itself is saved already).
	 *
	 * @param int    $id      Project post.
	 * @param array  $project Project.
	 * @param string $status  Post status for the units.
	 */
	public static function project_meta( int $id, array $project, string $status ): void {
		foreach ( Model::PROJECT_FIELDS as $key => $meta ) {
			if ( isset( $project[ $key ] ) && array() !== $project[ $key ] ) {
				$value = in_array( $key, array( 'name', 'summary', 'description' ), true ) ? self::texts( $project[ $key ] ) : $project[ $key ];
				update_post_meta( $id, $meta, wp_slash( $value ) );
			} else {
				delete_post_meta( $id, $meta );
			}
		}
		self::set_place( $id, $project );
		$cover = (string) ( $project['cover'] ?? '' );
		self::set_thumbnail( $id, $cover );
		self::save_units( $id, $project, $status );
	}

	/**
	 * Creates, updates and deletes the project's unit posts.
	 *
	 * @param int    $project_id Project post.
	 * @param array  $project    Project.
	 * @param string $status     Post status.
	 */
	private static function save_units( int $project_id, array $project, string $status ): void {
		$existing = array();
		foreach ( self::unit_posts( $project_id, 'any' ) as $post ) {
			$existing[ (string) get_post_meta( $post->ID, Model::META_UNIT_ID, true ) ] = $post->ID;
		}
		$types   = array_column( (array) ( $project['unitTypes'] ?? array() ), null, 'id' );
		$name    = self::main_text( $project['name'] ?? array() );
		$slug    = (string) get_post_field( 'post_name', $project_id );
		$wanted  = array();
		foreach ( array_values( (array) ( $project['units'] ?? array() ) ) as $index => $unit ) {
			$unit_id            = (string) $unit['id'];
			$wanted[ $unit_id ] = true;
			$type               = $types[ $unit['type'] ] ?? null;
			$post_id            = self::save_post(
				array(
					'ID'          => $existing[ $unit_id ] ?? 0,
					'post_type'   => Model::PROPERTY,
					'post_status' => $status,
					'post_title'  => $name . ' – ' . $unit_id,
					'post_name'   => sanitize_title( $slug . '-' . $unit_id ),
					'menu_order'  => $index,
				)
			);
			update_post_meta( $post_id, Model::UNIT_OF, $project_id );
			update_post_meta( $post_id, Model::META_UNIT_ID, $unit_id );
			update_post_meta( $post_id, Model::META_UNIT_TYPE, (string) $unit['type'] );
			self::set_meta( $post_id, Model::META_FLOOR, $unit['floor'] ?? null );
			self::set_meta( $post_id, Model::META_FLOORPLAN, $unit['floorplan'] ?? null );
			update_post_meta( $post_id, Model::META_SIZE, $unit['area_sqm'] ?? 0 );
			update_post_meta( $post_id, Model::META_PRICE, $unit['price_sar'] ?? 0 );
			update_post_meta( $post_id, Model::META_STATUS, $unit['status'] ?? 'available' );
			// Plain fields for the plugin's own record (the theme's ERP record replaces them with the full one).
			update_post_meta( $post_id, Model::META_BEDROOMS, $type['bedrooms'] ?? 0 );
			self::set_place( $post_id, $project );
		}
		foreach ( $existing as $unit_id => $post_id ) {
			if ( ! isset( $wanted[ (string) $unit_id ] ) ) {
				// Deleting (not trashing) sends the ERP a deletion through the plugin's before_delete_post hook.
				wp_delete_post( $post_id, true );
			}
		}
	}

	/**
	 * Inserts or updates a post without the slashing surprises of wp_insert_post.
	 *
	 * @param array $post Post fields.
	 * @return int Post id.
	 * @throws \RuntimeException When WordPress refuses the post.
	 */
	private static function save_post( array $post ): int {
		$post = wp_slash( $post );
		$id   = $post['ID'] ? wp_update_post( $post, true ) : wp_insert_post( $post, true );
		if ( is_wp_error( $id ) ) {
			throw new \RuntimeException( $id->get_error_message() ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- plain text: shown with textContent in the importer and by WP-CLI, never as HTML.
		}
		return (int) $id;
	}

	/**
	 * Sets or removes a meta value (null and "" remove it).
	 *
	 * @param int    $post_id Post.
	 * @param string $key     Meta key.
	 * @param mixed  $value   Value.
	 */
	private static function set_meta( int $post_id, string $key, $value ): void {
		if ( null === $value || '' === $value || array() === $value ) {
			delete_post_meta( $post_id, $key );
		} else {
			update_post_meta( $post_id, $key, wp_slash( $value ) );
		}
	}

	/**
	 * City and district terms.
	 *
	 * @param int   $post_id Post.
	 * @param array $item    Listing or project.
	 */
	private static function set_place( int $post_id, array $item ): void {
		$city     = Terms::place( Model::TAX_CITY, self::texts( $item['city'] ?? array() ) );
		$district = Terms::place( Model::TAX_DISTRICT, self::texts( $item['district'] ?? array() ) );
		wp_set_object_terms( $post_id, $city ? array( $city ) : array(), Model::TAX_CITY );
		wp_set_object_terms( $post_id, $district ? array( $district ) : array(), Model::TAX_DISTRICT );
	}

	/**
	 * The featured image from a media reference, when it is a library attachment ("wp:<id>").
	 *
	 * @param int    $post_id Post.
	 * @param string $ref     Media reference.
	 */
	private static function set_thumbnail( int $post_id, string $ref ): void {
		if ( preg_match( '/^wp:(\d+)$/', $ref, $m ) ) {
			set_post_thumbnail( $post_id, (int) $m[1] );
		} else {
			delete_post_thumbnail( $post_id );
		}
	}

	/**
	 * Writes a listing's fields (the post itself is saved already).
	 *
	 * @param int   $id Post.
	 * @param array $p  Listing.
	 */
	public static function property_meta( int $id, array $p ): void {
		update_post_meta( $id, Model::META_TITLE, self::texts( $p['title'] ?? array() ) );
		update_post_meta( $id, Model::META_DESCRIPTION, self::texts( $p['description'] ?? array() ) );
		update_post_meta( $id, Model::META_PRICE, $p['price_sar'] ?? 0 );
		update_post_meta( $id, Model::META_BEDROOMS, $p['bedrooms'] ?? 0 );
		update_post_meta( $id, Model::META_BATHROOMS, $p['bathrooms'] ?? 0 );
		update_post_meta( $id, Model::META_SIZE, $p['area_sqm'] ?? 0 );
		update_post_meta( $id, Model::META_STATUS, $p['status'] ?? 'available' );
		self::set_meta( $id, Model::META_RENT_PERIOD, $p['rent_period'] ?? null );
		self::set_meta( $id, Model::META_ROOMS, $p['rooms'] ?? null );
		self::set_meta( $id, Model::META_MASTER_BEDROOMS, $p['master_bedrooms'] ?? null );
		self::set_meta( $id, Model::META_GARAGE, $p['garage'] ?? null );
		self::set_meta( $id, Model::META_DRIVER_ROOM, $p['driver_room'] ?? null );
		self::set_meta( $id, Model::META_LAND, $p['land_area_sqm'] ?? null );
		self::set_meta( $id, Model::META_NEAR_PARK, isset( $p['near_park'] ) ? ( $p['near_park'] ? '1' : '0' ) : null );
		self::set_meta( $id, Model::META_FEATURED, ! empty( $p['featured'] ) ? '1' : null );
		self::set_meta( $id, Model::META_VIDEO, $p['video'] ?? null );
		self::set_meta( $id, Model::META_PROJECT, $p['project'] ?? null );
		self::set_meta( $id, Model::META_AGENT_SLUG, $p['agent'] ?? null );
		self::set_meta(
			$id,
			Model::META_LOCATION,
			// json_encode keeps every digit of the coordinates ("." . would round to 14).
			isset( $p['geo']['lat'], $p['geo']['lng'] ) ? wp_json_encode( $p['geo']['lat'] ) . ',' . wp_json_encode( $p['geo']['lng'] ) : null
		);
		self::set_meta( $id, Model::META_GALLERY, array_values( (array) ( $p['gallery'] ?? array() ) ) );
		self::set_meta( $id, Model::META_FLOORPLANS, array_values( (array) ( $p['floorplans'] ?? array() ) ) );
		self::set_thumbnail( $id, (string) ( $p['gallery'][0] ?? '' ) );

		$type = (string) ( $p['type'] ?? '' );
		if ( isset( Model::TYPES[ $type ] ) ) {
			$term = Terms::ensure( Model::TAX_TYPE, $type, Model::TYPES[ $type ][0], Model::TYPES[ $type ][1] );
			wp_set_object_terms( $id, $term ? array( $term ) : array(), Model::TAX_TYPE );
		}
		$purpose = Model::PURPOSES[ $p['purpose'] ?? 'sale' ] ?? Model::PURPOSES['sale'];
		$term    = Terms::ensure( Model::TAX_PURPOSE, $purpose[0], $purpose[1], $purpose[2] );
		wp_set_object_terms( $id, $term ? array( $term ) : array(), Model::TAX_PURPOSE );

		$features = array_values( array_filter( (array) ( $p['features'] ?? array() ), 'is_string' ) );
		$terms    = array();
		foreach ( $features as $key ) {
			$term = get_term_by( 'slug', $key, Model::TAX_FEATURE );
			if ( ! $term ) {
				$created = wp_insert_term( ucfirst( str_replace( '_', ' ', $key ) ), Model::TAX_FEATURE, array( 'slug' => $key ) );
				$term    = is_wp_error( $created ) ? null : get_term( (int) $created['term_id'], Model::TAX_FEATURE );
			}
			if ( $term instanceof \WP_Term ) {
				$terms[] = (int) $term->term_id;
			}
		}
		wp_set_object_terms( $id, $terms, Model::TAX_FEATURE );
		// The terms are for other plugins and filters; the order of the keys is the listing's.
		self::set_meta( $id, '_dsb_features', $features );
		self::set_place( $id, $p );
	}

	/**
	 * A number as stored ("1500000" → 1500000, "12.5" → 12.5).
	 *
	 * @param mixed $value Meta value.
	 * @return int|float
	 */
	public static function number( $value ) {
		if ( is_int( $value ) || is_float( $value ) ) {
			return $value;
		}
		$value = trim( (string) $value );
		if ( ! is_numeric( $value ) ) {
			return 0;
		}
		return $value + 0;
	}

	/**
	 * Optional values into $out under $key, only when stored.
	 *
	 * @param array    $out    Target.
	 * @param string   $key    Key.
	 * @param int      $id     Post.
	 * @param string   $meta   Meta key.
	 * @param callable $cast   Conversion.
	 */
	private static function optional( array &$out, string $key, int $id, string $meta, callable $cast ): void {
		if ( metadata_exists( 'post', $id, $meta ) ) {
			$out[ $key ] = $cast( get_post_meta( $id, $meta, true ) );
		}
	}

	/**
	 * A listing as the renderer's Property.
	 *
	 * @param \WP_Post|int $post Listing post.
	 * @return array
	 */
	public static function property( $post ): array {
		$post    = get_post( $post );
		$id      = (int) $post->ID;
		$int     = static function ( $v ) {
			return (int) self::number( $v );
		};
		$num     = array( self::class, 'number' );
		$purpose = Terms::first( $id, Model::TAX_PURPOSE );
		$type    = Terms::first( $id, Model::TAX_TYPE );
		$period  = (string) get_post_meta( $id, Model::META_RENT_PERIOD, true );
		$out     = array(
			'property_id' => $id,
			'slug'        => $post->post_name,
			'title'       => self::texts( get_post_meta( $id, Model::META_TITLE, true ) ),
			'description' => self::texts( get_post_meta( $id, Model::META_DESCRIPTION, true ) ),
			'purpose'     => $purpose && Model::PURPOSES['rent'][0] === $purpose->slug ? 'rent' : 'sale',
			'price_sar'   => $num( get_post_meta( $id, Model::META_PRICE, true ) ),
			'rent_period' => '' !== $period ? $period : null,
			'type'        => $type ? $type->slug : 'apartment',
			'status'      => (string) get_post_meta( $id, Model::META_STATUS, true ) ?: 'available',
			'city'        => Terms::place_of( $id, Model::TAX_CITY ),
			'district'    => Terms::place_of( $id, Model::TAX_DISTRICT ),
			'bedrooms'    => $int( get_post_meta( $id, Model::META_BEDROOMS, true ) ),
			'bathrooms'   => $int( get_post_meta( $id, Model::META_BATHROOMS, true ) ),
		);
		self::optional( $out, 'rooms', $id, Model::META_ROOMS, $int );
		self::optional( $out, 'master_bedrooms', $id, Model::META_MASTER_BEDROOMS, $int );
		self::optional( $out, 'garage', $id, Model::META_GARAGE, $int );
		self::optional( $out, 'driver_room', $id, Model::META_DRIVER_ROOM, $int );
		$out['area_sqm'] = $num( get_post_meta( $id, Model::META_SIZE, true ) );
		self::optional( $out, 'land_area_sqm', $id, Model::META_LAND, $num );
		self::optional(
			$out,
			'near_park',
			$id,
			Model::META_NEAR_PARK,
			static function ( $v ) {
				return '1' === (string) $v;
			}
		);
		$out['features'] = array_values( (array) ( get_post_meta( $id, '_dsb_features', true ) ?: array() ) );
		$location        = (string) get_post_meta( $id, Model::META_LOCATION, true );
		if ( preg_match( '/^\s*(-?[\d.]+(?:[eE][-+]?\d+)?)\s*,\s*(-?[\d.]+(?:[eE][-+]?\d+)?)/', $location, $m ) ) {
			$out['geo'] = array(
				'lat' => (float) $m[1],
				'lng' => (float) $m[2],
			);
		}
		$out['gallery']    = array_values( (array) ( get_post_meta( $id, Model::META_GALLERY, true ) ?: array() ) );
		$out['floorplans'] = array_values( (array) ( get_post_meta( $id, Model::META_FLOORPLANS, true ) ?: array() ) );
		self::optional( $out, 'video', $id, Model::META_VIDEO, 'strval' );
		$out['featured'] = '1' === (string) get_post_meta( $id, Model::META_FEATURED, true );
		self::optional( $out, 'project', $id, Model::META_PROJECT, 'strval' );
		self::optional( $out, 'agent', $id, Model::META_AGENT_SLUG, 'strval' );
		return $out;
	}

	/**
	 * A project as the renderer's Project, with its units.
	 *
	 * @param \WP_Post|int $post Project post.
	 * @param string       $unit_status Post status of the units to include.
	 * @return array
	 */
	public static function project( $post, string $unit_status = 'publish' ): array {
		$post  = get_post( $post );
		$id    = (int) $post->ID;
		$field = static function ( string $key, $default ) use ( $id ) {
			$meta = Model::PROJECT_FIELDS[ $key ];
			return metadata_exists( 'post', $id, $meta ) ? get_post_meta( $id, $meta, true ) : $default;
		};
		$out   = array(
			'slug'        => $post->post_name,
			'name'        => self::texts( $field( 'name', array() ) ),
			'summary'     => self::texts( $field( 'summary', array() ) ),
			'description' => self::texts( $field( 'description', array() ) ),
			'status'      => (string) $field( 'status', 'off-plan' ),
			'city'        => Terms::place_of( $id, Model::TAX_CITY ),
			'district'    => Terms::place_of( $id, Model::TAX_DISTRICT ),
		);
		foreach ( array( 'geo', 'handover' ) as $key ) {
			$value = $field( $key, null );
			if ( null !== $value && '' !== $value && array() !== $value ) {
				$out[ $key ] = $value;
			}
		}
		$out['cover']   = (string) $field( 'cover', '' );
		$out['gallery'] = array_values( (array) $field( 'gallery', array() ) );
		$starting       = $field( 'starting_price_sar', null );
		if ( null !== $starting && '' !== $starting ) {
			$out['starting_price_sar'] = self::number( $starting );
		}
		$out['unitTypes'] = array_values( (array) $field( 'unitTypes', array() ) );
		$out['units']     = array();
		foreach ( self::unit_posts( $id, $unit_status ) as $unit ) {
			$uid  = (int) $unit->ID;
			$item = array(
				'id'          => (string) get_post_meta( $uid, Model::META_UNIT_ID, true ),
				'property_id' => $uid,
				'type'        => (string) get_post_meta( $uid, Model::META_UNIT_TYPE, true ),
			);
			if ( metadata_exists( 'post', $uid, Model::META_FLOOR ) ) {
				$item['floor'] = (int) get_post_meta( $uid, Model::META_FLOOR, true );
			}
			$item['area_sqm']  = self::number( get_post_meta( $uid, Model::META_SIZE, true ) );
			$item['price_sar'] = self::number( get_post_meta( $uid, Model::META_PRICE, true ) );
			$item['status']    = (string) get_post_meta( $uid, Model::META_STATUS, true ) ?: 'available';
			if ( metadata_exists( 'post', $uid, Model::META_FLOORPLAN ) ) {
				$item['floorplan'] = (string) get_post_meta( $uid, Model::META_FLOORPLAN, true );
			}
			$out['units'][] = $item;
		}
		$masterplan = $field( 'masterplan', null );
		if ( is_array( $masterplan ) && $masterplan ) {
			$out['masterplan'] = $masterplan;
		}
		$out['paymentPlans'] = array_values( (array) $field( 'paymentPlans', array() ) );
		$out['progress']     = array_values( (array) $field( 'progress', array() ) );
		$out['brochures']    = array_values( (array) $field( 'brochures', array() ) );
		$out['amenities']    = array_values( (array) $field( 'amenities', array() ) );
		return $out;
	}

	/**
	 * A project's unit posts, in their order.
	 *
	 * @param int    $project_id Project post.
	 * @param string $status     Post status ("any" for all).
	 * @return \WP_Post[]
	 */
	public static function unit_posts( int $project_id, string $status = 'publish' ): array {
		return get_posts(
			array(
				'post_type'        => Model::PROPERTY,
				'post_status'      => $status,
				'posts_per_page'   => -1,
				'meta_key'         => Model::UNIT_OF, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_key
				'meta_value'       => (string) $project_id, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_value
				'orderby'          => array(
					'menu_order' => 'ASC',
					'ID'         => 'ASC',
				),
				'suppress_filters' => true,
			)
		);
	}

	/**
	 * Whether a property post is a project unit.
	 *
	 * @param int $post_id Post.
	 * @return bool
	 */
	public static function is_unit( int $post_id ): bool {
		return (bool) get_post_meta( $post_id, Model::UNIT_OF, true );
	}

	/**
	 * The site's published listings (units excluded), projects and agents, as the renderer's SiteContent.
	 *
	 * @return array{properties: array, projects: array, agents: array, countries: array, destinations: array, insights: array}
	 */
	public static function site_content(): array {
		$query = static function ( string $type, array $extra = array() ): array {
			return get_posts(
				array_merge(
					array(
						'post_type'        => $type,
						'post_status'      => 'publish',
						'posts_per_page'   => -1,
						'orderby'          => array(
							'menu_order' => 'ASC',
							'ID'         => 'ASC',
						),
						'suppress_filters' => true,
					),
					$extra
				)
			);
		};
		$listings = $query(
			Model::PROPERTY,
			array(
				'meta_query' => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_query_meta_query
					array(
						'key'     => Model::UNIT_OF,
						'compare' => 'NOT EXISTS',
					),
				),
			)
		);
		return array(
			'properties' => array_map( array( self::class, 'property' ), $listings ),
			'projects'   => array_map( array( self::class, 'project' ), $query( Model::PROJECT ) ),
			'agents'     => array_map( array( self::class, 'agent' ), $query( Model::AGENT ) ),
			'countries'  => array_map( array( self::class, 'country' ), $query( Model::COUNTRY ) ),
			'destinations' => array_map( array( self::class, 'destination' ), $query( Model::DESTINATION ) ),
			'insights'     => array_map( array( self::class, 'insight' ), $query( Model::INSIGHT ) ),
		);
	}
}
