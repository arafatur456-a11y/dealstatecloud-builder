<?php
/**
 * The admin editors' form fields → the shapes of @dsb/schema.
 *
 * @package DealState
 */

namespace DealState\Content;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Turns the posted form (already unslashed) into a listing or project. Values that do not parse are kept as
 * they are, so Validate reports them instead of them being silently dropped.
 */
final class Input {
	/**
	 * A listing from the form.
	 *
	 * @param array $f Posted fields.
	 * @return array
	 */
	public static function property( array $f ): array {
		$p = array(
			'slug'        => self::slug( $f['slug'] ?? '' ),
			'title'       => self::text( $f['title'] ?? null ),
			'description' => self::text( $f['description'] ?? null, true ),
			'purpose'     => (string) ( $f['purpose'] ?? 'sale' ),
			'price_sar'   => self::number( $f['price_sar'] ?? '' ),
			'rent_period' => in_array( $f['rent_period'] ?? '', array( 'yearly', 'monthly' ), true ) ? $f['rent_period'] : null,
			'type'        => (string) ( $f['type'] ?? '' ),
			'status'      => (string) ( $f['status'] ?? 'available' ),
			'city'        => self::text( $f['city'] ?? null ),
			'district'    => self::text( $f['district'] ?? null ),
			'bedrooms'    => self::count( $f['bedrooms'] ?? '' ),
			'bathrooms'   => self::count( $f['bathrooms'] ?? '' ),
		);
		foreach ( array( 'rooms', 'master_bedrooms', 'garage', 'driver_room' ) as $key ) {
			if ( '' !== trim( (string) ( $f[ $key ] ?? '' ) ) ) {
				$p[ $key ] = self::count( $f[ $key ] );
			}
		}
		$p['area_sqm'] = self::number( $f['area_sqm'] ?? '' );
		if ( '' !== trim( (string) ( $f['land_area_sqm'] ?? '' ) ) ) {
			$p['land_area_sqm'] = self::number( $f['land_area_sqm'] );
		}
		if ( in_array( $f['near_park'] ?? '', array( '0', '1' ), true ) ) {
			$p['near_park'] = '1' === $f['near_park'];
		}
		$p['features'] = self::keys( $f['features'] ?? array(), $f['features_extra'] ?? '' );
		$geo           = self::geo( $f['geo'] ?? '' );
		if ( null !== $geo ) {
			$p['geo'] = $geo;
		}
		$p['gallery']    = self::media_list( $f['gallery'] ?? '' );
		$p['floorplans'] = self::media_list( $f['floorplans'] ?? '' );
		$video           = trim( (string) ( $f['video'] ?? '' ) );
		if ( '' !== $video ) {
			$p['video'] = $video;
		}
		$p['featured'] = ! empty( $f['featured'] );
		$project       = trim( (string) ( $f['project'] ?? '' ) );
		if ( '' !== $project ) {
			$p['project'] = $project;
		}
		$agent = trim( (string) ( $f['agent'] ?? '' ) );
		if ( '' !== $agent ) {
			$p['agent'] = $agent;
		}
		return $p;
	}

	/**
	 * An agent from the form (content.agents shape; empty optional fields are left out).
	 *
	 * @param array $f Posted fields.
	 * @return array
	 */
	public static function agent( array $f ): array {
		$a = array(
			'slug'  => self::slug( $f['slug'] ?? '' ),
			'name'  => self::text( $f['name'] ?? null ),
			'role'  => self::text( $f['role'] ?? null ),
			'bio'   => self::text( $f['bio'] ?? null, true ),
			'photo' => trim( (string) ( $f['photo'] ?? '' ) ),
		);
		foreach ( array( 'region', 'languages' ) as $key ) {
			$text = self::text( $f[ $key ] ?? null );
			if ( '' !== $text['en'] . $text['ar'] ) {
				$a[ $key ] = $text;
			}
		}
		foreach ( array( 'fal', 'phone', 'whatsapp', 'email' ) as $key ) {
			$value = trim( sanitize_text_field( (string) ( $f[ $key ] ?? '' ) ) );
			if ( 'phone' === $key || 'whatsapp' === $key ) {
				$value = str_replace( array( ' ', '-', '(', ')' ), '', $value );
			}
			if ( '' !== $value ) {
				$a[ $key ] = $value;
			}
		}
		foreach ( array( 'years', 'closed_sar', 'response_minutes' ) as $key ) {
			if ( '' !== trim( (string) ( $f[ $key ] ?? '' ) ) ) {
				$a[ $key ] = self::number( $f[ $key ] );
			}
		}
		$a['areas'] = array();
		foreach ( self::rows( $f['areas'] ?? array() ) as $row ) {
			$area = array( 'name' => self::text( $row['name'] ?? null ) );
			if ( '' === $area['name']['en'] . $area['name']['ar'] ) {
				continue;
			}
			$city = self::text( $row['city'] ?? null );
			if ( '' !== $city['en'] . $city['ar'] ) {
				$area['city'] = $city;
			}
			$image = trim( (string) ( $row['image'] ?? '' ) );
			if ( '' !== $image ) {
				$area['image'] = $image;
			}
			$a['areas'][] = $area;
		}
		return $a;
	}

	/**
	 * A project from the form.
	 *
	 * @param array $f Posted fields.
	 * @return array
	 */
	public static function project( array $f ): array {
		$p   = array(
			'slug'        => self::slug( $f['slug'] ?? '' ),
			'name'        => self::text( $f['name'] ?? null ),
			'summary'     => self::text( $f['summary'] ?? null, true ),
			'description' => self::text( $f['description'] ?? null, true ),
			'status'      => (string) ( $f['status'] ?? '' ),
			'city'        => self::text( $f['city'] ?? null ),
			'district'    => self::text( $f['district'] ?? null ),
		);
		$geo = self::geo( $f['geo'] ?? '' );
		if ( null !== $geo ) {
			$p['geo'] = $geo;
		}
		$handover = trim( (string) ( $f['handover'] ?? '' ) );
		if ( '' !== $handover ) {
			$p['handover'] = $handover;
		}
		$p['cover']   = trim( (string) ( $f['cover'] ?? '' ) );
		$p['gallery'] = self::media_list( $f['gallery'] ?? '' );
		if ( '' !== trim( (string) ( $f['starting_price_sar'] ?? '' ) ) ) {
			$p['starting_price_sar'] = self::number( $f['starting_price_sar'] );
		}
		$p['unitTypes'] = array();
		foreach ( self::rows( $f['unitTypes'] ?? array() ) as $row ) {
			$type = array(
				'id'       => self::slug( $row['id'] ?? '' ),
				'label'    => self::text( $row['label'] ?? null ),
				'bedrooms' => self::count( $row['bedrooms'] ?? '' ),
			);
			if ( '' !== trim( (string) ( $row['floorplan'] ?? '' ) ) ) {
				$type['floorplan'] = trim( $row['floorplan'] );
			}
			$p['unitTypes'][] = $type;
		}
		$p['units'] = array();
		foreach ( self::rows( $f['units'] ?? array() ) as $row ) {
			$unit = array(
				'id'   => trim( (string) ( $row['id'] ?? '' ) ),
				'type' => trim( (string) ( $row['type'] ?? '' ) ),
			);
			if ( '' !== trim( (string) ( $row['floor'] ?? '' ) ) ) {
				$floor         = trim( (string) $row['floor'] );
				$unit['floor'] = preg_match( '/^-?\d+$/', $floor ) ? (int) $floor : $floor;
			}
			$unit['area_sqm']  = self::number( $row['area_sqm'] ?? '' );
			$unit['price_sar'] = self::number( $row['price_sar'] ?? '' );
			$unit['status']    = (string) ( $row['status'] ?? 'available' );
			if ( '' !== trim( (string) ( $row['floorplan'] ?? '' ) ) ) {
				$unit['floorplan'] = trim( $row['floorplan'] );
			}
			$p['units'][] = $unit;
		}
		$image = trim( (string) ( $f['masterplan']['image'] ?? '' ) );
		$zones = self::zones( (string) ( $f['masterplan']['zones'] ?? '' ) );
		if ( '' !== $image || $zones ) {
			$p['masterplan'] = array(
				'image' => $image,
				'zones' => $zones,
			);
		}
		$p['paymentPlans'] = array();
		foreach ( self::rows( $f['paymentPlans'] ?? array() ) as $row ) {
			$p['paymentPlans'][] = array(
				'name'       => self::text( $row['name'] ?? null ),
				'milestones' => self::milestones( (string) ( $row['milestones'] ?? '' ) ),
			);
		}
		$p['progress'] = array();
		foreach ( self::rows( $f['progress'] ?? array() ) as $row ) {
			$p['progress'][] = array(
				'date'    => trim( (string) ( $row['date'] ?? '' ) ),
				'percent' => self::number( $row['percent'] ?? '' ),
				'caption' => self::text( $row['caption'] ?? null ),
				'media'   => self::media_list( $row['media'] ?? '' ),
			);
		}
		$p['brochures'] = array();
		foreach ( self::rows( $f['brochures'] ?? array() ) as $row ) {
			$file = array();
			foreach ( array( 'en', 'ar' ) as $lang ) {
				if ( '' !== trim( (string) ( $row['file'][ $lang ] ?? '' ) ) ) {
					$file[ $lang ] = trim( $row['file'][ $lang ] );
				}
			}
			$p['brochures'][] = array(
				'label' => self::text( $row['label'] ?? null ),
				'file'  => $file,
				'gated' => ! empty( $row['gated'] ),
			);
		}
		$p['amenities'] = self::keys( $f['amenities'] ?? array(), $f['amenities_extra'] ?? '' );
		return $p;
	}

	/**
	 * Milestones from lines of "percent | English | Arabic".
	 *
	 * @param string $text Lines.
	 * @return array
	 */
	public static function milestones( string $text ): array {
		$out = array();
		foreach ( preg_split( '/\R/u', $text ) as $line ) {
			if ( '' === trim( $line ) ) {
				continue;
			}
			$parts = array_map( 'trim', explode( '|', $line ) );
			$out[] = array(
				'label'   => array(
					'en' => $parts[1] ?? '',
					'ar' => $parts[2] ?? '',
				),
				'percent' => self::number( rtrim( $parts[0], '% ' ) ),
			);
		}
		return $out;
	}

	/**
	 * Milestones back as lines, for the form.
	 *
	 * @param array $milestones Milestones.
	 * @return string
	 */
	public static function milestones_text( array $milestones ): string {
		$lines = array();
		foreach ( $milestones as $m ) {
			$lines[] = ( $m['percent'] ?? '' ) . ' | ' . ( $m['label']['en'] ?? '' ) . ' | ' . ( $m['label']['ar'] ?? '' );
		}
		return implode( "\n", $lines );
	}

	/**
	 * Masterplan zones from lines of "unit polygon".
	 *
	 * @param string $text Lines.
	 * @return array
	 */
	public static function zones( string $text ): array {
		$out = array();
		foreach ( preg_split( '/\R/u', $text ) as $line ) {
			$line = trim( $line );
			if ( '' === $line ) {
				continue;
			}
			$parts = preg_split( '/\s+/', $line, 2 );
			$out[] = array(
				'unit'    => $parts[0],
				'polygon' => trim( $parts[1] ?? '' ),
			);
		}
		return $out;
	}

	/**
	 * Zones back as lines.
	 *
	 * @param array $zones Zones.
	 * @return string
	 */
	public static function zones_text( array $zones ): string {
		return implode(
			"\n",
			array_map(
				static function ( $zone ) {
					return ( $zone['unit'] ?? '' ) . ' ' . ( $zone['polygon'] ?? '' );
				},
				$zones
			)
		);
	}

	/**
	 * Both languages, trimmed; multi-line texts keep their line breaks.
	 *
	 * @param mixed $value     {en, ar}.
	 * @param bool  $multiline Textarea.
	 * @return array{en: string, ar: string}
	 */
	public static function text( $value, bool $multiline = false ): array {
		$out = array();
		foreach ( array( 'en', 'ar' ) as $lang ) {
			$text         = (string) ( is_array( $value ) ? ( $value[ $lang ] ?? '' ) : '' );
			$out[ $lang ] = $multiline ? trim( str_replace( "\r\n", "\n", sanitize_textarea_field( $text ) ) ) : trim( sanitize_text_field( $text ) );
		}
		return $out;
	}

	/**
	 * A slug as typed, normalised the way WordPress does.
	 *
	 * @param mixed $value Value.
	 * @return string
	 */
	public static function slug( $value ): string {
		return sanitize_title( (string) $value );
	}

	/**
	 * A number ("1,500,000" and Arabic digits are accepted).
	 *
	 * @param mixed $value Value.
	 * @return mixed int|float, or the text when it is not a number.
	 */
	public static function number( $value ) {
		$text = trim( (string) $value );
		$text = strtr( $text, array_combine( array( '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '٫', '٬' ), array( '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', ',' ) ) );
		$text = str_replace( array( ',', ' ' ), '', $text );
		return is_numeric( $text ) ? $text + 0 : $text;
	}

	/**
	 * A whole number.
	 *
	 * @param mixed $value Value.
	 * @return mixed int, or the value when it is not a whole number.
	 */
	public static function count( $value ) {
		$number = self::number( '' === trim( (string) $value ) ? '0' : $value );
		return is_int( $number ) ? $number : $value;
	}

	/**
	 * Keys from checkboxes plus a comma-separated list.
	 *
	 * @param mixed $checked Checked keys.
	 * @param mixed $extra   More keys.
	 * @return string[]
	 */
	public static function keys( $checked, $extra ): array {
		$keys = array_map( 'strval', (array) $checked );
		foreach ( preg_split( '/[,،\s]+/u', (string) $extra ) as $key ) {
			if ( '' !== $key ) {
				$keys[] = $key;
			}
		}
		return array_values( array_unique( array_map( 'trim', $keys ) ) );
	}

	/**
	 * A map position from "lat, lng".
	 *
	 * @param mixed $value Value.
	 * @return array|null
	 */
	public static function geo( $value ): ?array {
		$value = trim( (string) $value );
		if ( '' === $value ) {
			return null;
		}
		$parts = array_map( 'trim', explode( ',', $value ) );
		return array(
			'lat' => is_numeric( $parts[0] ?? '' ) ? (float) $parts[0] : ( $parts[0] ?? '' ),
			'lng' => is_numeric( $parts[1] ?? '' ) ? (float) $parts[1] : ( $parts[1] ?? '' ),
		);
	}

	/**
	 * Media references from the picker's JSON list.
	 *
	 * @param mixed $value JSON array.
	 * @return string[]
	 */
	public static function media_list( $value ): array {
		$list = is_array( $value ) ? $value : json_decode( (string) $value, true );
		return is_array( $list ) ? array_values( array_filter( array_map( 'strval', $list ), 'strlen' ) ) : array();
	}

	/**
	 * Repeater rows in their order, without the row template.
	 *
	 * @param mixed $rows Posted rows.
	 * @return array[]
	 */
	public static function rows( $rows ): array {
		$out = array();
		foreach ( (array) $rows as $key => $row ) {
			if ( '__i__' !== (string) $key && is_array( $row ) ) {
				$out[] = $row;
			}
		}
		return $out;
	}

	/**
	 * A country from the form (content.countries shape).
	 *
	 * @param array $f Posted fields.
	 * @return array
	 */
	public static function country( array $f ): array {
		$c       = array(
			'slug'    => self::slug( $f['slug'] ?? '' ),
			'name'    => self::text( $f['name'] ?? null ),
			'summary' => self::text( $f['summary'] ?? null, true ),
			'image'   => trim( (string) ( $f['image'] ?? '' ) ),
		);
		$tagline = self::text( $f['tagline'] ?? null );
		if ( '' !== $tagline['en'] . $tagline['ar'] ) {
			$c['tagline'] = $tagline;
		}
		$c['cities'] = array();
		foreach ( self::rows( $f['cities'] ?? array() ) as $row ) {
			$city = self::text( $row['name'] ?? null );
			if ( '' !== $city['en'] . $city['ar'] ) {
				$c['cities'][] = array( 'name' => $city );
			}
		}
		$c['geo'] = array(
			'lat' => self::number( $f['lat'] ?? 0 ),
			'lng' => self::number( $f['lng'] ?? 0 ),
		);
		return $c;
	}

	/**
	 * A destination from the form (content.destinations shape).
	 *
	 * @param array $f Posted fields.
	 * @return array
	 */
	public static function destination( array $f ): array {
		$place = self::country( $f );
		$d     = array(
			'slug'     => $place['slug'],
			'name'     => $place['name'],
			'category' => self::text( $f['category'] ?? null ),
		);
		if ( isset( $place['tagline'] ) ) {
			$d['tagline'] = $place['tagline'];
		}
		return $d + array(
			'summary' => $place['summary'],
			'image'   => $place['image'],
			'gallery' => self::media_list( $f['gallery'] ?? '' ),
			'cities'  => $place['cities'],
			'geo'     => $place['geo'],
		);
	}

	/**
	 * An insight from the form (content.insights shape).
	 *
	 * @param array $f Posted fields.
	 * @return array
	 */
	public static function insight( array $f ): array {
		$i      = array(
			'slug'     => self::slug( $f['slug'] ?? '' ),
			'title'    => self::text( $f['title'] ?? null ),
			'category' => self::text( $f['category'] ?? null ),
			'date'     => trim( (string) ( $f['date'] ?? '' ) ),
			'excerpt'  => self::text( $f['excerpt'] ?? null, true ),
			'body'     => self::text( $f['body'] ?? null, true ),
			'image'    => trim( (string) ( $f['image'] ?? '' ) ),
		);
		$author = self::text( $f['author'] ?? null );
		if ( '' !== $author['en'] . $author['ar'] ) {
			$i['author'] = $author;
		}
		return $i;
	}
}
