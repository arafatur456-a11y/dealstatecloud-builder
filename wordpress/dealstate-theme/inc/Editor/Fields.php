<?php
/**
 * A section's fields (from the design's manifest) as editor controls, and back.
 *
 * @package DealState
 */

namespace DealState\Editor;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Maps the manifest's field kinds (packages/schema/src/template-manifest.ts) onto flat editor settings, the shape
 * Elementor keeps for a widget, and reads them back into section data (section-data.ts). Plain PHP with no
 * WordPress or Elementor calls, so tests/editor-fields.php checks every demo section both ways.
 *
 * Setting names:
 * - text and rich text in both languages: "<key>__en", "<key>__ar" (one "<key>" when not localized);
 * - link: "<key>__label__en", "<key>__label__ar" (or "<key>__label") and "<key>__href";
 * - ref: "<key>__ids", "<key>__filter" ("status=available|reserved; city=riyadh"), "<key>__sort", "<key>__limit";
 * - image {id, url}, images [{id, url}], number, select, toggle ("yes" or ""), color, form: "<key>";
 * - list: "<key>", a list of items with the same names inside (and Elementor's "_id").
 */
final class Fields {
	const LANGS = array( 'en', 'ar' );

	/** The schema's link targets (primitives.ts, hrefSchema). */
	const HREF = '/^(?:#[A-Za-z][\w-]*|\/[^\s]*|https:\/\/\S+|tel:\+?\d{6,16}|mailto:[^\s@]+@[^\s@]+)$/';

	const HEX = '/^#[0-9a-fA-F]{6}$/';

	const SORTS = array( 'newest', 'price_asc', 'price_desc', 'featured' );

	/**
	 * Section data → editor settings. The renderer puts the manifest's defaults under a section's data
	 * (section-vm.ts), so the editor starts from both: it shows what the page shows.
	 *
	 * @param array    $fields    The section's field definitions.
	 * @param array    $data      Section data.
	 * @param callable $image_out Media reference → array{id: int|string, url: string}.
	 * @param array    $defaults  The manifest's defaults for the section.
	 * @return array
	 */
	public static function settings( array $fields, array $data, callable $image_out, array $defaults = array() ): array {
		$data = array_merge( $defaults, $data );
		$out  = array();
		foreach ( $fields as $key => $field ) {
			$out += self::leaf_settings( (string) $key, $field, $data[ $key ] ?? null, $image_out );
		}
		return $out;
	}

	/**
	 * One field's settings.
	 *
	 * @param string   $key       Field key.
	 * @param array    $field     Definition.
	 * @param mixed    $value     Value (null when absent).
	 * @param callable $image_out See settings().
	 * @return array
	 */
	private static function leaf_settings( string $key, array $field, $value, callable $image_out ): array {
		switch ( $field['kind'] ) {
			case 'text':
			case 'richtext':
				return self::text_settings( $key, $field, $value );
			case 'link':
				$value = is_array( $value ) ? $value : array();
				return self::text_settings( $key . '__label', $field, $value['label'] ?? null ) + array( $key . '__href' => (string) ( $value['href'] ?? '' ) );
			case 'image':
				return array( $key => is_string( $value ) && '' !== $value ? $image_out( $value ) : self::no_image() );
			case 'images':
				return array( $key => array_values( array_map( $image_out, array_filter( is_array( $value ) ? $value : array(), 'is_string' ) ) ) );
			case 'number':
				return array( $key => is_int( $value ) || is_float( $value ) ? $value : '' );
			case 'toggle':
				return array( $key => true === $value ? 'yes' : '' );
			case 'select':
			case 'color':
			case 'form':
				return array( $key => is_string( $value ) ? $value : '' );
			case 'ref':
				$value  = is_array( $value ) ? $value : array();
				$filter = array();
				foreach ( (array) ( $value['filter'] ?? array() ) as $name => $match ) {
					$filter[] = $name . '=' . ( is_bool( $match ) ? ( $match ? 'true' : 'false' ) : (string) $match );
				}
				return array(
					$key . '__ids'    => array_map( 'strval', (array) ( $value['ids'] ?? array() ) ),
					$key . '__filter' => implode( '; ', $filter ),
					$key . '__sort'   => (string) ( $value['sort'] ?? '' ),
					$key . '__limit'  => isset( $value['limit'] ) ? (int) $value['limit'] : '',
				);
			case 'list':
				$items = array();
				foreach ( array_values( is_array( $value ) ? $value : array() ) as $index => $item ) {
					$row = array( '_id' => self::item_id( $key, $index ) );
					foreach ( $field['item'] as $item_key => $item_field ) {
						$row += self::leaf_settings( (string) $item_key, $item_field, is_array( $item ) ? ( $item[ $item_key ] ?? null ) : null, $image_out );
					}
					$items[] = $row;
				}
				return array( $key => $items );
		}
		return array();
	}

	/**
	 * Text settings: one per language, or one.
	 *
	 * @param string $name  Setting name.
	 * @param array  $field Definition.
	 * @param mixed  $value Value.
	 * @return array
	 */
	private static function text_settings( string $name, array $field, $value ): array {
		if ( empty( $field['localized'] ) ) {
			return array( $name => is_string( $value ) ? $value : '' );
		}
		$out = array();
		foreach ( self::LANGS as $lang ) {
			$out[ $name . '__' . $lang ] = is_array( $value ) && is_string( $value[ $lang ] ?? null ) ? $value[ $lang ] : '';
		}
		return $out;
	}

	/**
	 * Editor settings → section data: text is cut to its length, numbers are kept in range and links must have
	 * an address the schema accepts. An empty value is left out, unless the field has a default: then it is
	 * kept (an empty text, no image, a toggle off), or the renderer would show the default in its place.
	 *
	 * @param array    $fields   The section's field definitions.
	 * @param array    $settings Editor settings.
	 * @param callable $image_in array{id, url} → media reference, or "" for none.
	 * @param array    $defaults The manifest's defaults for the section.
	 * @return array
	 */
	public static function data( array $fields, array $settings, callable $image_in, array $defaults = array() ): array {
		$out = array();
		foreach ( $fields as $key => $field ) {
			$value = self::leaf_data( (string) $key, $field, $settings, $image_in );
			if ( null !== $value ) {
				$out[ $key ] = $value;
			} elseif ( array_key_exists( $key, $defaults ) ) {
				$out[ $key ] = self::empty_value( $field );
			}
		}
		return $out;
	}

	/**
	 * A field's empty value, which stands in for its default.
	 *
	 * @param array $field Definition.
	 * @return mixed
	 */
	private static function empty_value( array $field ) {
		switch ( $field['kind'] ) {
			case 'text':
			case 'richtext':
				return empty( $field['localized'] ) ? '' : array_fill_keys( self::LANGS, '' );
			case 'images':
			case 'list':
				return array();
			case 'toggle':
				return false;
			case 'ref':
				return new \stdClass();
		}
		return null;
	}

	/**
	 * One field's value, or null for none.
	 *
	 * @param string   $key      Field key.
	 * @param array    $field    Definition.
	 * @param array    $settings Settings.
	 * @param callable $image_in See data().
	 * @return mixed
	 */
	private static function leaf_data( string $key, array $field, array $settings, callable $image_in ) {
		switch ( $field['kind'] ) {
			case 'text':
			case 'richtext':
				return self::text_data( $key, $field, $settings, (int) ( $field['max'] ?? ( 'richtext' === $field['kind'] ? 5000 : 200 ) ) );
			case 'link':
				$href = self::href( (string) ( $settings[ $key . '__href' ] ?? '' ) );
				if ( '' === $href ) {
					return null;
				}
				$label = self::text_data( $key . '__label', $field, $settings, 60 );
				return array(
					'label' => null === $label ? ( empty( $field['localized'] ) ? '' : array_fill_keys( self::LANGS, '' ) ) : $label,
					'href'  => $href,
				);
			case 'image':
				$ref = is_array( $settings[ $key ] ?? null ) ? (string) $image_in( $settings[ $key ] ) : '';
				return '' === $ref ? null : $ref;
			case 'images':
				$refs = array();
				foreach ( is_array( $settings[ $key ] ?? null ) ? $settings[ $key ] : array() as $image ) {
					$ref = is_array( $image ) ? (string) $image_in( $image ) : '';
					if ( '' !== $ref ) {
						$refs[] = $ref;
					}
				}
				$refs = array_slice( $refs, 0, (int) ( $field['max'] ?? 12 ) );
				return $refs ? $refs : null;
			case 'number':
				return self::number( $settings[ $key ] ?? '', $field );
			case 'toggle':
				$on = $settings[ $key ] ?? '';
				return 'yes' === $on || true === $on;
			case 'select':
				$value = (string) ( $settings[ $key ] ?? '' );
				return in_array( $value, array_column( $field['options'], 'value' ), true ) ? $value : null;
			case 'color':
				$value = (string) ( $settings[ $key ] ?? '' );
				return preg_match( self::HEX, $value ) ? strtolower( $value ) : null;
			case 'form':
				$value = (string) ( $settings[ $key ] ?? '' );
				return preg_match( '/^[a-z0-9][a-z0-9-]{0,63}$/', $value ) ? $value : null;
			case 'ref':
				return self::ref_data( $key, $field, $settings );
			case 'list':
				$items = array();
				foreach ( is_array( $settings[ $key ] ?? null ) ? $settings[ $key ] : array() as $row ) {
					if ( ! is_array( $row ) ) {
						continue;
					}
					$item = array();
					foreach ( $field['item'] as $item_key => $item_field ) {
						$value = self::leaf_data( (string) $item_key, $item_field, $row, $image_in );
						if ( null !== $value ) {
							$item[ $item_key ] = $value;
						}
					}
					$items[] = $item;
				}
				$items = array_slice( $items, 0, (int) ( $field['max'] ?? 20 ) );
				return $items ? $items : null;
		}
		return null;
	}

	/**
	 * Text in both languages (null when both are empty), or one text (null when empty).
	 *
	 * @param string $name     Setting name.
	 * @param array  $field    Definition.
	 * @param array  $settings Settings.
	 * @param int    $max      Longest text.
	 * @return mixed
	 */
	private static function text_data( string $name, array $field, array $settings, int $max ) {
		$multiline = 'richtext' === $field['kind'] || ! empty( $field['multiline'] );
		$clean     = static function ( $value ) use ( $max, $multiline ): string {
			$value = str_replace( "\r\n", "\n", is_scalar( $value ) ? (string) $value : '' );
			if ( ! $multiline ) {
				$value = (string) preg_replace( '/\s*\n\s*/', ' ', $value );
			}
			$value = trim( $value );
			return function_exists( 'mb_substr' ) ? mb_substr( $value, 0, $max ) : substr( $value, 0, $max );
		};
		if ( empty( $field['localized'] ) ) {
			$value = $clean( $settings[ $name ] ?? '' );
			return '' === $value ? null : $value;
		}
		$out = array();
		foreach ( self::LANGS as $lang ) {
			$out[ $lang ] = $clean( $settings[ $name . '__' . $lang ] ?? '' );
		}
		return '' === $out['en'] && '' === $out['ar'] ? null : $out;
	}

	/**
	 * A link address the schema accepts; a bare domain gets https://; anything else is dropped.
	 *
	 * @param string $href Address.
	 * @return string
	 */
	public static function href( string $href ): string {
		$href = trim( $href );
		if ( '' === $href || strlen( $href ) > 500 ) {
			return '';
		}
		if ( ! preg_match( self::HREF, $href ) && preg_match( '/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i', $href ) ) {
			$href = 'https://' . $href;
		}
		return preg_match( self::HREF, $href ) ? $href : '';
	}

	/**
	 * A number in the field's range, or null.
	 *
	 * @param mixed $value Value.
	 * @param array $field Definition.
	 * @return int|float|null
	 */
	private static function number( $value, array $field ) {
		if ( is_array( $value ) ) {
			$value = $value['size'] ?? '';
		}
		if ( ! is_numeric( $value ) ) {
			return null;
		}
		$number = 0 + $value;
		if ( isset( $field['min'] ) && $number < $field['min'] ) {
			$number = $field['min'];
		}
		if ( isset( $field['max'] ) && $number > $field['max'] ) {
			$number = $field['max'];
		}
		return is_float( $number ) && floor( $number ) === $number && abs( $number ) < PHP_INT_MAX ? (int) $number : $number;
	}

	/**
	 * Which items a ref field shows (always an object: empty means "all").
	 *
	 * @param string $key      Field key.
	 * @param array  $field    Definition.
	 * @param array  $settings Settings.
	 * @return array|\stdClass
	 */
	private static function ref_data( string $key, array $field, array $settings ) {
		$max = (int) ( $field['maxItems'] ?? 12 );
		$out = array();
		$ids = array();
		foreach ( (array) ( $settings[ $key . '__ids' ] ?? array() ) as $id ) {
			$id = trim( (string) $id );
			if ( '' !== $id && strlen( $id ) <= 80 ) {
				$ids[] = ctype_digit( $id ) && '0' !== $id[0] ? (int) $id : $id;
			}
		}
		if ( $ids ) {
			$out['ids'] = array_slice( array_values( array_unique( $ids, SORT_REGULAR ) ), 0, $max );
		}
		$filter = array();
		foreach ( preg_split( '/[;\n]+/', (string) ( $settings[ $key . '__filter' ] ?? '' ) ) as $pair ) {
			if ( ! preg_match( '/^\s*([a-z][a-z0-9_-]{0,63})\s*=\s*(.*?)\s*$/i', $pair, $m ) || '' === $m[2] ) {
				continue;
			}
			$value = substr( $m[2], 0, 80 );
			if ( 'true' === $value || 'false' === $value ) {
				$value = 'true' === $value;
			} elseif ( is_numeric( $value ) && preg_match( '/^-?\d+(\.\d+)?$/', $value ) ) {
				$value = 0 + $value;
			}
			$filter[ strtolower( $m[1] ) ] = $value;
		}
		if ( $filter ) {
			$out['filter'] = $filter;
		}
		$sort = (string) ( $settings[ $key . '__sort' ] ?? '' );
		if ( in_array( $sort, self::SORTS, true ) ) {
			$out['sort'] = $sort;
		}
		$limit = $settings[ $key . '__limit' ] ?? '';
		if ( is_numeric( $limit ) && (int) $limit >= 1 ) {
			$out['limit'] = min( $max, (int) $limit );
		}
		return $out ? $out : new \stdClass();
	}

	/**
	 * An empty image setting.
	 *
	 * @return array
	 */
	public static function no_image(): array {
		return array(
			'id'  => '',
			'url' => '',
		);
	}

	/**
	 * A stable id for a list item (Elementor's repeater rows need one).
	 *
	 * @param string $key   Field key.
	 * @param int    $index Row.
	 * @return string
	 */
	private static function item_id( string $key, int $index ): string {
		return substr( md5( $key . ':' . $index ), 0, 7 );
	}

	/**
	 * The editor controls for a section's fields, in the editor's language: plain arrays the Elementor widget
	 * turns into controls (name, kind, label, default, and options, min, max, step, rows, fields for lists).
	 *
	 * @param array  $fields   The section's field definitions.
	 * @param array  $defaults Settings for the section's defaults (settings() of the manifest's defaults).
	 * @param string $ui       Editor language, "en" or "ar".
	 * @param array  $choices  Options for refs and forms: array{forms: array<string,string>, properties: array<string,string>, projects: array<string,string>}.
	 * @return array[]
	 */
	public static function controls( array $fields, array $defaults, string $ui, array $choices ): array {
		$out = array();
		foreach ( $fields as $key => $field ) {
			foreach ( self::field_controls( (string) $key, $field, $ui, $choices ) as $control ) {
				if ( array_key_exists( $control['name'], $defaults ) ) {
					$control['default'] = $defaults[ $control['name'] ];
				}
				$out[] = $control;
			}
		}
		return $out;
	}

	/**
	 * One field's controls.
	 *
	 * @param string $key     Field key.
	 * @param array  $field   Definition.
	 * @param string $ui      Editor language.
	 * @param array  $choices See controls().
	 * @return array[]
	 */
	private static function field_controls( string $key, array $field, string $ui, array $choices ): array {
		$label = self::label( $field['label'] ?? $key, $ui );
		$help  = isset( $field['help'] ) ? self::label( $field['help'], $ui ) : '';
		$base  = static function ( string $name, string $kind, string $text ) use ( $help ): array {
			return array(
				'name'  => $name,
				'kind'  => $kind,
				'label' => $text,
				'help'  => $help,
			);
		};
		switch ( $field['kind'] ) {
			case 'text':
			case 'richtext':
				$kind = 'richtext' === $field['kind'] ? 'textarea' : ( empty( $field['multiline'] ) ? 'text' : 'textarea' );
				return self::text_controls( $key, $kind, $label, $field, $ui, $base );
			case 'link':
				$controls   = self::text_controls( $key . '__label', 'text', $label, $field, $ui, $base );
				$controls[] = $base( $key . '__href', 'text', $label . ' · ' . ( 'ar' === $ui ? 'الرابط' : 'Link' ) ) + array( 'placeholder' => '/contact, #register, https://…' );
				return $controls;
			case 'image':
				return array( $base( $key, 'media', $label ) );
			case 'images':
				return array( $base( $key, 'gallery', $label ) );
			case 'number':
				$unit = isset( $field['unit'] ) ? ' (' . self::label( $field['unit'], $ui ) . ')' : '';
				return array(
					$base( $key, 'number', $label . $unit ) + array_intersect_key( $field, array_flip( array( 'min', 'max', 'step' ) ) ),
				);
			case 'select':
				$options = array( '' => '—' );
				foreach ( $field['options'] as $option ) {
					$options[ $option['value'] ] = self::label( $option['label'], $ui );
				}
				return array( $base( $key, 'select', $label ) + array( 'options' => $options ) );
			case 'toggle':
				return array( $base( $key, 'switcher', $label ) );
			case 'color':
				return array( $base( $key, 'color', $label ) );
			case 'form':
				return array( $base( $key, 'select', $label ) + array( 'options' => array( '' => '—' ) + $choices['forms'] ) );
			case 'ref':
				$ar    = 'ar' === $ui;
				$items = $choices[ $field['collection'] ] ?? array();
				return array(
					$base( $key . '__ids', 'select2', $label . ' · ' . ( $ar ? 'عناصر محددة' : 'Chosen items' ) ) + array( 'options' => $items ),
					$base( $key . '__filter', 'text', $label . ' · ' . ( $ar ? 'تصفية' : 'Filter' ) ) + array( 'placeholder' => 'status=available|reserved' ),
					$base( $key . '__sort', 'select', $label . ' · ' . ( $ar ? 'الترتيب' : 'Order' ) ) + array(
						'options' => array(
							''           => '—',
							'featured'   => $ar ? 'المميزة أولاً' : 'Featured first',
							'newest'     => $ar ? 'الأحدث' : 'Newest',
							'price_asc'  => $ar ? 'السعر تصاعدياً' : 'Price, low to high',
							'price_desc' => $ar ? 'السعر تنازلياً' : 'Price, high to low',
						),
					),
					$base( $key . '__limit', 'number', $label . ' · ' . ( $ar ? 'العدد' : 'How many' ) ) + array(
						'min' => 1,
						'max' => (int) ( $field['maxItems'] ?? 12 ),
					),
				);
			case 'list':
				$inner = array();
				foreach ( $field['item'] as $item_key => $item_field ) {
					foreach ( self::field_controls( (string) $item_key, $item_field, $ui, $choices ) as $control ) {
						$inner[] = $control;
					}
				}
				$title = '';
				foreach ( $field['item'] as $item_key => $item_field ) {
					if ( 'text' === $item_field['kind'] ) {
						$title = empty( $item_field['localized'] ) ? $item_key : $item_key . '__' . $ui;
						break;
					}
				}
				return array(
					$base( $key, 'list', $label ) + array(
						'fields'    => $inner,
						'title'     => $title,
						'itemLabel' => isset( $field['itemLabel'] ) ? self::label( $field['itemLabel'], $ui ) : '',
					),
				);
		}
		return array();
	}

	/**
	 * Text controls: English and Arabic, or one.
	 *
	 * @param string   $name  Setting name.
	 * @param string   $kind  text or textarea.
	 * @param string   $label Label.
	 * @param array    $field Definition.
	 * @param string   $ui    Editor language.
	 * @param callable $base  Control maker.
	 * @return array[]
	 */
	private static function text_controls( string $name, string $kind, string $label, array $field, string $ui, callable $base ): array {
		if ( empty( $field['localized'] ) ) {
			return array( $base( $name, $kind, $label ) + array( 'max' => (int) ( $field['max'] ?? ( 'textarea' === $kind ? 5000 : 200 ) ) ) );
		}
		$names = 'ar' === $ui
			? array(
				'en' => 'الإنجليزية',
				'ar' => 'العربية',
			)
			: array(
				'en' => 'English',
				'ar' => 'Arabic',
			);
		$limit = array( 'max' => (int) ( $field['max'] ?? ( 'textarea' === $kind ? 5000 : 200 ) ) );
		$out   = array();
		foreach ( self::LANGS as $lang ) {
			$out[] = $base( $name . '__' . $lang, $kind, $label . ' · ' . $names[ $lang ] ) + array( 'lang' => $lang ) + $limit;
		}
		return $out;
	}

	/**
	 * A label in the editor's language.
	 *
	 * @param mixed  $text Text in both languages, or a string.
	 * @param string $ui   Editor language.
	 * @return string
	 */
	public static function label( $text, string $ui ): string {
		if ( is_array( $text ) ) {
			return (string) ( $text[ $ui ] ?? $text['en'] ?? '' );
		}
		return (string) $text;
	}
}
