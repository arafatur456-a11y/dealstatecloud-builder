<?php
/**
 * The rules of @dsb/schema's propertySchema and projectSchema, for content edited in WordPress.
 *
 * @package DealState
 */

namespace DealState\Content;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Checks listings and projects before they are published: content the renderer would refuse stays a draft and
 * the editor shows why. Media references may also be library attachments ("wp:<id>").
 */
final class Validate {
	const SLUG     = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';
	const KEY      = '/^[a-z][a-z0-9_]{0,39}$/';
	const UNIT_ID  = '/^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/';
	const PERIOD   = '/^\d{4}-(?:0[1-9]|1[0-2]|Q[1-4])$/';
	const HTTPS    = '/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d{2,5})?(?:[\/?#]\S*)?$/i';
	const MEDIA    = '/^media\/(?!.*\.\.)[A-Za-z0-9._\-\/]+\.[A-Za-z0-9]{2,5}$/';
	const POLYGON  = '/^(?:\d{1,3}(?:\.\d+)?,\d{1,3}(?:\.\d+)? ?){3,}$/';

	/**
	 * Problems with a listing, as "field: message" lines (none when it is valid).
	 *
	 * @param array $p Listing (Store::property shape).
	 * @return string[]
	 */
	public static function property( array $p ): array {
		$e = array();
		self::slug( $e, 'slug', $p['slug'] ?? '' );
		self::text( $e, 'title', $p['title'] ?? null, 150, true );
		self::text( $e, 'description', $p['description'] ?? null, 5000 );
		self::text( $e, 'city', $p['city'] ?? null, 80 );
		self::text( $e, 'district', $p['district'] ?? null, 80 );
		self::in( $e, 'purpose', $p['purpose'] ?? null, array( 'sale', 'rent' ) );
		self::in( $e, 'type', $p['type'] ?? null, array_keys( Model::TYPES ) );
		self::in( $e, 'status', $p['status'] ?? null, Model::LISTING_STATUSES );
		$rent = 'rent' === ( $p['purpose'] ?? '' );
		if ( in_array( $p['rent_period'] ?? null, array( 'yearly', 'monthly' ), true ) !== $rent ) {
			$e[] = 'rent_period: ' . __( 'Rentals need a rent period; sales have none.', 'dealstate' );
		}
		if ( ( 'sold' === ( $p['status'] ?? '' ) && $rent ) || ( 'rented' === ( $p['status'] ?? '' ) && ! $rent ) ) {
			$e[] = 'status: ' . __( 'Only a sale can be sold and only a rental can be rented.', 'dealstate' );
		}
		self::number( $e, 'price_sar', $p['price_sar'] ?? null );
		self::number( $e, 'area_sqm', $p['area_sqm'] ?? null );
		self::number( $e, 'land_area_sqm', $p['land_area_sqm'] ?? 0 );
		foreach ( array( 'bedrooms', 'bathrooms', 'rooms', 'master_bedrooms', 'garage', 'driver_room' ) as $key ) {
			self::count( $e, $key, $p[ $key ] ?? 0 );
		}
		self::keys( $e, 'features', $p['features'] ?? array(), 40 );
		self::geo( $e, 'geo', $p['geo'] ?? null );
		self::media_list( $e, 'gallery', $p['gallery'] ?? array(), 60 );
		self::media_list( $e, 'floorplans', $p['floorplans'] ?? array(), 20 );
		if ( isset( $p['video'] ) && ! preg_match( self::HTTPS, (string) $p['video'] ) ) {
			$e[] = 'video: ' . __( 'Use an https:// link.', 'dealstate' );
		}
		if ( isset( $p['project'] ) ) {
			self::slug( $e, 'project', $p['project'] );
		}
		if ( isset( $p['agent'] ) ) {
			self::slug( $e, 'agent', $p['agent'] );
		}
		return $e;
	}

	/**
	 * Problems with an agent (the rules of @dsb/schema's agentSchema).
	 *
	 * @param array $a Agent (Store::agent shape).
	 * @return string[]
	 */
	public static function agent( array $a ): array {
		$e = array();
		self::slug( $e, 'slug', $a['slug'] ?? '' );
		self::text( $e, 'name', $a['name'] ?? null, 80, true );
		self::text( $e, 'role', $a['role'] ?? null, 80, true );
		self::text( $e, 'region', $a['region'] ?? null, 80 );
		self::text( $e, 'bio', $a['bio'] ?? null, 3000, true );
		self::text( $e, 'languages', $a['languages'] ?? null, 120 );
		self::media( $e, 'photo', $a['photo'] ?? '' );
		if ( isset( $a['fal'] ) && ! preg_match( '/^\d{10}$/', (string) $a['fal'] ) ) {
			$e[] = 'fal: ' . __( 'A FAL licence number has 10 digits.', 'dealstate' );
		}
		foreach ( array( 'phone', 'whatsapp' ) as $key ) {
			if ( isset( $a[ $key ] ) && ! preg_match( '/^\+[1-9]\d{7,14}$/', (string) $a[ $key ] ) ) {
				$e[] = "$key: " . __( 'Use the international form, such as +966500000000.', 'dealstate' );
			}
		}
		if ( isset( $a['email'] ) && ( strlen( (string) $a['email'] ) > 200 || ! preg_match( '/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/', (string) $a['email'] ) ) ) {
			$e[] = 'email: ' . __( 'Use an email address, such as name@example.com.', 'dealstate' );
		}
		if ( isset( $a['years'] ) && ( ! is_int( $a['years'] ) || $a['years'] < 0 || $a['years'] > 80 ) ) {
			$e[] = 'years: ' . __( 'Use a whole number from 0 to 80.', 'dealstate' );
		}
		if ( isset( $a['closed_sar'] ) ) {
			self::number( $e, 'closed_sar', $a['closed_sar'] );
		}
		if ( isset( $a['response_minutes'] ) && ( ! is_int( $a['response_minutes'] ) || $a['response_minutes'] < 1 || $a['response_minutes'] > 10080 ) ) {
			$e[] = 'response_minutes: ' . __( 'Use a whole number of minutes from 1 to 10080.', 'dealstate' );
		}
		$areas = (array) ( $a['areas'] ?? array() );
		if ( count( $areas ) > 12 ) {
			/* translators: %d: most items. */
			$e[] = 'areas: ' . sprintf( __( 'Choose up to %d.', 'dealstate' ), 12 );
		}
		foreach ( array_values( $areas ) as $i => $area ) {
			self::text( $e, "areas.$i.name", $area['name'] ?? null, 80, true );
			self::text( $e, "areas.$i.city", $area['city'] ?? null, 80 );
			if ( isset( $area['image'] ) ) {
				self::media( $e, "areas.$i.image", $area['image'] );
			}
		}
		return $e;
	}

	/**
	 * Problems with a country (content.countries item).
	 *
	 * @param array $c Country (Store::country shape).
	 * @return string[]
	 */
	public static function country( array $c ): array {
		$e = array();
		self::slug( $e, 'slug', $c['slug'] ?? '' );
		self::text( $e, 'name', $c['name'] ?? null, 80, true );
		self::text( $e, 'tagline', $c['tagline'] ?? null, 160 );
		self::text( $e, 'summary', $c['summary'] ?? null, 3000, true );
		self::media( $e, 'image', $c['image'] ?? '' );
		$cities = (array) ( $c['cities'] ?? array() );
		if ( count( $cities ) > 20 ) {
			/* translators: %d: most items. */
			$e[] = 'cities: ' . sprintf( __( 'Choose up to %d.', 'dealstate' ), 20 );
		}
		foreach ( array_values( $cities ) as $i => $city ) {
			self::text( $e, "cities.$i.name", $city['name'] ?? null, 80, true );
		}
		$geo = $c['geo'] ?? null;
		if ( ! is_array( $geo ) || ! is_numeric( $geo['lat'] ?? null ) || ! is_numeric( $geo['lng'] ?? null ) ) {
			$e[] = 'geo: ' . __( 'Give the map pin a latitude and a longitude.', 'dealstate' );
		} else {
			self::geo( $e, 'geo', $geo );
		}
		return $e;
	}

	/**
	 * Problems with a destination (content.destinations item): a country's checks, plus its category and pictures.
	 *
	 * @param array $d Destination (Store::destination shape).
	 * @return string[]
	 */
	public static function destination( array $d ): array {
		$e = self::country( $d );
		self::text( $e, 'category', $d['category'] ?? null, 60, true );
		self::media_list( $e, 'gallery', $d['gallery'] ?? array(), 12 );
		return $e;
	}

	/**
	 * Problems with an insight (content.insights item).
	 *
	 * @param array $i Insight (Store::insight shape).
	 * @return string[]
	 */
	public static function insight( array $i ): array {
		$e = array();
		self::slug( $e, 'slug', $i['slug'] ?? '' );
		self::text( $e, 'title', $i['title'] ?? null, 160, true );
		self::text( $e, 'category', $i['category'] ?? null, 60, true );
		self::text( $e, 'excerpt', $i['excerpt'] ?? null, 400, true );
		self::text( $e, 'body', $i['body'] ?? null, 20000, true );
		self::text( $e, 'author', $i['author'] ?? null, 80 );
		self::media( $e, 'image', $i['image'] ?? '' );
		$date = (string) ( $i['date'] ?? '' );
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m ) || ! checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ) {
			$e[] = 'date: ' . __( 'Enter a date (2026-11-04).', 'dealstate' );
		}
		return $e;
	}

	/**
	 * Problems with a project and its units.
	 *
	 * @param array $p Project (Store::project shape).
	 * @return string[]
	 */
	public static function project( array $p ): array {
		$e = array();
		self::slug( $e, 'slug', $p['slug'] ?? '' );
		self::text( $e, 'name', $p['name'] ?? null, 100, true );
		self::text( $e, 'summary', $p['summary'] ?? null, 300 );
		self::text( $e, 'description', $p['description'] ?? null, 5000 );
		self::text( $e, 'city', $p['city'] ?? null, 80 );
		self::text( $e, 'district', $p['district'] ?? null, 80 );
		self::in( $e, 'status', $p['status'] ?? null, Model::PROJECT_STATUSES );
		self::geo( $e, 'geo', $p['geo'] ?? null );
		if ( isset( $p['handover'] ) && ! preg_match( self::PERIOD, (string) $p['handover'] ) ) {
			$e[] = 'handover: ' . __( 'Use a year and month (2027-06) or quarter (2027-Q2).', 'dealstate' );
		}
		self::media( $e, 'cover', $p['cover'] ?? '' );
		self::media_list( $e, 'gallery', $p['gallery'] ?? array(), 60 );
		if ( isset( $p['starting_price_sar'] ) ) {
			self::number( $e, 'starting_price_sar', $p['starting_price_sar'] );
		}
		$types = array();
		foreach ( (array) ( $p['unitTypes'] ?? array() ) as $i => $type ) {
			self::slug( $e, "unitTypes.$i.id", $type['id'] ?? '' );
			self::text( $e, "unitTypes.$i.label", $type['label'] ?? null, 60, true );
			self::count( $e, "unitTypes.$i.bedrooms", $type['bedrooms'] ?? 0 );
			if ( isset( $type['floorplan'] ) ) {
				self::media( $e, "unitTypes.$i.floorplan", $type['floorplan'] );
			}
			$types[ (string) ( $type['id'] ?? '' ) ] = true;
		}
		$units = array();
		foreach ( (array) ( $p['units'] ?? array() ) as $i => $unit ) {
			$id = (string) ( $unit['id'] ?? '' );
			if ( ! preg_match( self::UNIT_ID, $id ) ) {
				$e[] = "units.$i.id: " . __( 'Use up to 24 letters, digits, "-" or "_".', 'dealstate' );
			} elseif ( isset( $units[ $id ] ) ) {
				/* translators: %s: unit number. */
				$e[] = "units.$i.id: " . sprintf( __( 'Unit %s is listed twice.', 'dealstate' ), $id );
			}
			$units[ $id ] = true;
			if ( ! isset( $types[ (string) ( $unit['type'] ?? '' ) ] ) ) {
				$e[] = "units.$i.type: " . __( 'Choose one of the project\'s unit types.', 'dealstate' );
			}
			if ( isset( $unit['floor'] ) && ( ! is_int( $unit['floor'] ) || $unit['floor'] < -5 || $unit['floor'] > 200 ) ) {
				$e[] = "units.$i.floor: " . __( 'Use a floor from -5 to 200.', 'dealstate' );
			}
			self::number( $e, "units.$i.area_sqm", $unit['area_sqm'] ?? null );
			self::number( $e, "units.$i.price_sar", $unit['price_sar'] ?? null );
			self::in( $e, "units.$i.status", $unit['status'] ?? null, Model::UNIT_STATUSES );
			if ( isset( $unit['floorplan'] ) ) {
				self::media( $e, "units.$i.floorplan", $unit['floorplan'] );
			}
		}
		if ( isset( $p['masterplan'] ) ) {
			self::media( $e, 'masterplan.image', $p['masterplan']['image'] ?? '' );
			foreach ( (array) ( $p['masterplan']['zones'] ?? array() ) as $i => $zone ) {
				if ( ! isset( $units[ (string) ( $zone['unit'] ?? '' ) ] ) ) {
					$e[] = "masterplan.zones.$i.unit: " . __( 'No unit has this number.', 'dealstate' );
				}
				if ( ! preg_match( self::POLYGON, (string) ( $zone['polygon'] ?? '' ) ) ) {
					$e[] = "masterplan.zones.$i.polygon: " . __( 'Use at least three "x,y" points in percent.', 'dealstate' );
				}
			}
		}
		foreach ( (array) ( $p['paymentPlans'] ?? array() ) as $i => $plan ) {
			self::text( $e, "paymentPlans.$i.name", $plan['name'] ?? null, 60, true );
			$milestones = (array) ( $plan['milestones'] ?? array() );
			$total      = 0.0;
			foreach ( $milestones as $m => $milestone ) {
				self::text( $e, "paymentPlans.$i.milestones.$m.label", $milestone['label'] ?? null, 80, true );
				$percent = $milestone['percent'] ?? null;
				if ( ( ! is_int( $percent ) && ! is_float( $percent ) ) || $percent <= 0 || $percent > 100 ) {
					$e[] = "paymentPlans.$i.milestones.$m.percent: " . __( 'Use a percentage above 0 and up to 100.', 'dealstate' );
				} else {
					$total += $percent;
				}
			}
			if ( ! $milestones || count( $milestones ) > 24 ) {
				$e[] = "paymentPlans.$i.milestones: " . __( 'A plan has 1 to 24 milestones.', 'dealstate' );
			} elseif ( 100.0 !== round( $total, 2 ) ) {
				/* translators: %s: the milestones' total percentage. */
				$e[] = "paymentPlans.$i.milestones: " . sprintf( __( 'The milestones add up to %s%%, not 100%%.', 'dealstate' ), round( $total, 2 ) );
			}
		}
		foreach ( (array) ( $p['progress'] ?? array() ) as $i => $step ) {
			if ( ! preg_match( self::PERIOD, (string) ( $step['date'] ?? '' ) ) ) {
				$e[] = "progress.$i.date: " . __( 'Use a year and month (2027-06) or quarter (2027-Q2).', 'dealstate' );
			}
			$percent = $step['percent'] ?? null;
			if ( ( ! is_int( $percent ) && ! is_float( $percent ) ) || $percent < 0 || $percent > 100 ) {
				$e[] = "progress.$i.percent: " . __( 'Use a percentage from 0 to 100.', 'dealstate' );
			}
			self::text( $e, "progress.$i.caption", $step['caption'] ?? null, 500 );
			self::media_list( $e, "progress.$i.media", $step['media'] ?? array(), 20 );
		}
		foreach ( (array) ( $p['brochures'] ?? array() ) as $i => $brochure ) {
			self::text( $e, "brochures.$i.label", $brochure['label'] ?? null, 60, true );
			foreach ( array( 'en', 'ar' ) as $lang ) {
				if ( isset( $brochure['file'][ $lang ] ) ) {
					self::media( $e, "brochures.$i.file.$lang", $brochure['file'][ $lang ] );
				}
			}
		}
		self::keys( $e, 'amenities', $p['amenities'] ?? array(), 40 );
		return $e;
	}

	/**
	 * A slug.
	 *
	 * @param string[] $e     Problems.
	 * @param string   $path  Field.
	 * @param mixed    $value Value.
	 */
	private static function slug( array &$e, string $path, $value ): void {
		if ( ! is_string( $value ) || strlen( $value ) > 80 || ! preg_match( self::SLUG, $value ) ) {
			$e[] = "$path: " . __( 'Use lowercase letters, digits and single hyphens.', 'dealstate' );
		}
	}

	/**
	 * A text in both languages.
	 *
	 * @param string[] $e        Problems.
	 * @param string   $path     Field.
	 * @param mixed    $value    {en, ar}.
	 * @param int      $max      Longest text.
	 * @param bool     $required At least one language.
	 */
	private static function text( array &$e, string $path, $value, int $max, bool $required = false ): void {
		$en = trim( (string) ( $value['en'] ?? '' ) );
		$ar = trim( (string) ( $value['ar'] ?? '' ) );
		if ( mb_strlen( $en ) > $max || mb_strlen( $ar ) > $max ) {
			/* translators: %d: number of characters. */
			$e[] = "$path: " . sprintf( __( 'Keep it to %d characters.', 'dealstate' ), $max );
		}
		if ( $required && '' === $en && '' === $ar ) {
			$e[] = "$path: " . __( 'Write it in at least one language.', 'dealstate' );
		}
	}

	/**
	 * One of a list.
	 *
	 * @param string[] $e       Problems.
	 * @param string   $path    Field.
	 * @param mixed    $value   Value.
	 * @param string[] $allowed Values.
	 */
	private static function in( array &$e, string $path, $value, array $allowed ): void {
		if ( ! in_array( $value, $allowed, true ) ) {
			/* translators: %s: the allowed values. */
			$e[] = "$path: " . sprintf( __( 'Choose one of: %s.', 'dealstate' ), implode( ', ', $allowed ) );
		}
	}

	/**
	 * A number of 0 or more.
	 *
	 * @param string[] $e     Problems.
	 * @param string   $path  Field.
	 * @param mixed    $value Value.
	 */
	private static function number( array &$e, string $path, $value ): void {
		if ( ( ! is_int( $value ) && ! is_float( $value ) ) || $value < 0 || ! is_finite( (float) $value ) ) {
			$e[] = "$path: " . __( 'Use a number of 0 or more.', 'dealstate' );
		}
	}

	/**
	 * A whole number from 0 to 99.
	 *
	 * @param string[] $e     Problems.
	 * @param string   $path  Field.
	 * @param mixed    $value Value.
	 */
	private static function count( array &$e, string $path, $value ): void {
		if ( ! is_int( $value ) || $value < 0 || $value > 99 ) {
			$e[] = "$path: " . __( 'Use a whole number from 0 to 99.', 'dealstate' );
		}
	}

	/**
	 * Feature or amenity keys.
	 *
	 * @param string[] $e     Problems.
	 * @param string   $path  Field.
	 * @param mixed    $value Keys.
	 * @param int      $max   Most keys.
	 */
	private static function keys( array &$e, string $path, $value, int $max ): void {
		$value = (array) $value;
		if ( count( $value ) > $max ) {
			/* translators: %d: most items. */
			$e[] = "$path: " . sprintf( __( 'Choose up to %d.', 'dealstate' ), $max );
		}
		foreach ( $value as $key ) {
			if ( ! is_string( $key ) || ! preg_match( self::KEY, $key ) ) {
				$e[] = "$path: " . __( 'Use lowercase keys such as "private_pool".', 'dealstate' );
				return;
			}
		}
	}

	/**
	 * A map position.
	 *
	 * @param string[] $e     Problems.
	 * @param string   $path  Field.
	 * @param mixed    $value {lat, lng} or null.
	 */
	private static function geo( array &$e, string $path, $value ): void {
		if ( null === $value ) {
			return;
		}
		$lat = $value['lat'] ?? null;
		$lng = $value['lng'] ?? null;
		if ( ! is_numeric( $lat ) || ! is_numeric( $lng ) || abs( (float) $lat ) > 90 || abs( (float) $lng ) > 180 ) {
			$e[] = "$path: " . __( 'Use a latitude and longitude, such as 24.7136, 46.6753.', 'dealstate' );
		}
	}

	/**
	 * A media reference: a library attachment, a file of the design's demo, or an https link.
	 *
	 * @param string[] $e     Problems.
	 * @param string   $path  Field.
	 * @param mixed    $value Reference.
	 */
	private static function media( array &$e, string $path, $value ): void {
		if ( ! self::is_media( $value ) ) {
			$e[] = "$path: " . __( 'Choose an image or file from the media library.', 'dealstate' );
		}
	}

	/**
	 * Whether a value is a media reference.
	 *
	 * @param mixed $value Reference.
	 * @return bool
	 */
	public static function is_media( $value ): bool {
		if ( ! is_string( $value ) || strlen( $value ) > 300 ) {
			return false;
		}
		if ( preg_match( '/^wp:(\d+)$/', $value, $m ) ) {
			return 'attachment' === get_post_type( (int) $m[1] );
		}
		return (bool) ( preg_match( self::MEDIA, $value ) || preg_match( self::HTTPS, $value ) );
	}

	/**
	 * A list of media references.
	 *
	 * @param string[] $e     Problems.
	 * @param string   $path  Field.
	 * @param mixed    $value References.
	 * @param int      $max   Most items.
	 */
	private static function media_list( array &$e, string $path, $value, int $max ): void {
		$value = (array) $value;
		if ( count( $value ) > $max ) {
			/* translators: %d: most items. */
			$e[] = "$path: " . sprintf( __( 'Choose up to %d.', 'dealstate' ), $max );
		}
		foreach ( $value as $i => $ref ) {
			self::media( $e, "$path.$i", $ref );
		}
	}
}
