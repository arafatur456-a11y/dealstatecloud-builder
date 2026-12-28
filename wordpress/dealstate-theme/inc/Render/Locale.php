<?php
/**
 * Language-specific formatting, matching packages/renderer/src/strings.ts and the runtime's Intl settings.
 *
 * @package DealState
 */

namespace DealState\Render;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * UI strings, plurals, numbers, prices and dates for one language. Written without the intl extension (often
 * missing on shared hosting); the output is what Node's ICU gives for the same values, which the parity test
 * checks on every demo page.
 */
final class Locale {
	const ARABIC_DIGITS = array( '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩' );

	const MONTHS = array(
		'en' => array( 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec' ),
		'ar' => array( 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر' ),
	);

	/** @var string "en" or "ar" */
	public $lang;

	/** @var string "latn" or "arab" */
	public $digits;

	/** @var array<string, string> */
	public $strings;

	/**
	 * @param string                $lang    "en" or "ar".
	 * @param string                $digits  "latn" or "arab".
	 * @param array<string, string> $strings UI strings (core with the design's on top).
	 */
	public function __construct( string $lang, string $digits, array $strings ) {
		$this->lang    = 'ar' === $lang ? 'ar' : 'en';
		$this->digits  = 'arab' === $digits ? 'arab' : 'latn';
		$this->strings = $strings;
	}

	/**
	 * A UI string with {placeholders} filled in; the key itself when the string is missing.
	 *
	 * @param string               $key    String key.
	 * @param array<string, mixed> $params Placeholder values.
	 * @return string
	 */
	public function t( string $key, array $params = array() ): string {
		return self::fill( $this->strings[ $key ] ?? $key, $params );
	}

	/**
	 * A plural string ("bedrooms.one", "bedrooms.few", …) for a count.
	 *
	 * @param string               $key    Key without the category.
	 * @param int                  $count  Count.
	 * @param array<string, mixed> $params More placeholder values.
	 * @return string
	 */
	public function plural( string $key, int $count, array $params = array() ): string {
		$category = $this->plural_category( $count );
		$template = $this->strings[ "{$key}.{$category}" ] ?? $this->strings[ "{$key}.other" ] ?? $key;
		return self::fill( $template, array_merge( array( 'count' => $this->number( $count ) ), $params ) );
	}

	/**
	 * CLDR plural category of a whole number.
	 *
	 * @param int $n Count.
	 * @return string
	 */
	public function plural_category( int $n ): string {
		if ( 'en' === $this->lang ) {
			return 1 === $n ? 'one' : 'other';
		}
		$mod = abs( $n ) % 100;
		if ( 0 === $n ) {
			return 'zero';
		}
		if ( 1 === $n ) {
			return 'one';
		}
		if ( 2 === $n ) {
			return 'two';
		}
		if ( $mod >= 3 && $mod <= 10 ) {
			return 'few';
		}
		if ( $mod >= 11 && $mod <= 99 ) {
			return 'many';
		}
		return 'other';
	}

	/**
	 * A number with up to $fraction_digits decimals, grouped, in the page's digits.
	 *
	 * @param int|float $value           Number.
	 * @param int       $fraction_digits Most decimals (rounded half away from zero, as ICU does).
	 * @return string
	 */
	public function number( $value, int $fraction_digits = 0 ): string {
		$negative = $value < 0;
		$text     = $this->digits_of( $this->grouped( self::rounded( self::decimal( abs( $value ) ), $fraction_digits ) ) );
		if ( ! $negative || '0' === $text ) {
			return $text;
		}
		if ( 'en' === $this->lang ) {
			return '-' . $text;
		}
		return ( 'arab' === $this->digits ? "\u{061C}-" : "\u{200E}-" ) . $text;
	}

	/**
	 * An amount in Saudi riyals, without decimals.
	 *
	 * @param int|float $value Amount.
	 * @return string
	 */
	public function price( $value ): string {
		$amount = $this->number( abs( $value ) );
		if ( 'en' === $this->lang ) {
			return ( $value < 0 ? '-' : '' ) . "SAR\u{00A0}" . $amount;
		}
		$sign = $value < 0 ? ( 'arab' === $this->digits ? "\u{061C}-" : "\u{200E}-" ) : '';
		if ( 'arab' === $this->digits ) {
			return $sign . "\u{200F}" . $amount . "\u{00A0}ر.س.\u{200F}";
		}
		return "\u{200F}" . $sign . $amount . "\u{00A0}ر.س.\u{200F}";
	}

	/**
	 * "2026-09" → "Sept 2026" / "سبتمبر 2026"; "2028-Q4" → the "quarter" string.
	 *
	 * @param string $value Period.
	 * @return string
	 */
	public function period( string $value ): string {
		if ( preg_match( '/^(\d{4})-Q([1-4])$/', $value, $quarter ) ) {
			return $this->t(
				'quarter',
				array(
					'q'    => $this->number( (int) $quarter[2] ),
					'year' => str_replace( array( ',', '٬' ), '', $this->number( (int) $quarter[1] ) ),
				)
			);
		}
		$parts = explode( '-', $value );
		$year  = (int) $parts[0];
		$month = isset( $parts[1] ) ? (int) $parts[1] : 1;
		// Months past 12 or before 1 roll over, as JavaScript's Date does.
		$index = $month - 1;
		$year += intdiv( $index - ( ( ( $index % 12 ) + 12 ) % 12 ), 12 );
		$index = ( ( $index % 12 ) + 12 ) % 12;
		return self::MONTHS[ $this->lang ][ $index ] . ' ' . $this->digits_of( (string) $year );
	}

	/**
	 * "2026-11-04" → "4 Nov 2026" / "4 نوفمبر 2026": the day, then the month and year as period() writes them
	 * (Intl's day-month-year order in both languages).
	 *
	 * @param string $value Date.
	 * @return string
	 */
	public function date( string $value ): string {
		$parts = explode( '-', $value );
		return $this->digits_of( (string) (int) ( $parts[2] ?? 1 ) ) . ' ' . $this->period( $parts[0] . '-' . ( $parts[1] ?? '01' ) );
	}

	/**
	 * Fills {name} placeholders; unknown ones stay as they are.
	 *
	 * @param string               $template Template.
	 * @param array<string, mixed> $params   Values.
	 * @return string
	 */
	public static function fill( string $template, array $params ): string {
		return (string) preg_replace_callback(
			'/\{(\w+)\}/',
			static function ( $match ) use ( $params ) {
				return array_key_exists( $match[1], $params ) && null !== $params[ $match[1] ]
					? Html::js_string( $params[ $match[1] ] )
					: $match[0];
			},
			$template
		);
	}

	/**
	 * A non-negative number in plain decimal notation, as JavaScript prints it (shortest round-trip form).
	 *
	 * @param int|float $value Number.
	 * @return string
	 */
	private static function decimal( $value ): string {
		if ( is_int( $value ) ) {
			return (string) $value;
		}
		$text = Html::js_string( $value );
		if ( false === stripos( $text, 'e' ) ) {
			return $text;
		}
		// Exponent form: expand it.
		list( $mantissa, $exponent ) = explode( 'e', strtolower( $text ) );
		$exponent                    = (int) $exponent;
		$parts                       = explode( '.', $mantissa );
		$digits                      = $parts[0] . ( $parts[1] ?? '' );
		$point                       = strlen( $parts[0] ) + $exponent;
		if ( $point <= 0 ) {
			return '0.' . str_repeat( '0', -$point ) . $digits;
		}
		if ( $point >= strlen( $digits ) ) {
			return $digits . str_repeat( '0', $point - strlen( $digits ) );
		}
		return substr( $digits, 0, $point ) . '.' . substr( $digits, $point );
	}

	/**
	 * Rounds a decimal string half away from zero and drops trailing zeros.
	 *
	 * @param string $decimal  Non-negative decimal.
	 * @param int    $fraction Most decimals.
	 * @return string
	 */
	private static function rounded( string $decimal, int $fraction ): string {
		$parts = explode( '.', $decimal );
		$whole = $parts[0];
		$frac  = $parts[1] ?? '';
		if ( strlen( $frac ) > $fraction ) {
			$up     = (int) $frac[ $fraction ] >= 5;
			$frac   = substr( $frac, 0, $fraction );
			if ( $up ) {
				$all = $whole . $frac;
				for ( $i = strlen( $all ) - 1; $i >= 0; $i-- ) {
					if ( '9' === $all[ $i ] ) {
						$all[ $i ] = '0';
						continue;
					}
					$all[ $i ] = (string) ( (int) $all[ $i ] + 1 );
					break;
				}
				if ( $i < 0 ) {
					$all = '1' . $all;
				}
				$whole = substr( $all, 0, strlen( $all ) - $fraction );
				$frac  = substr( $all, strlen( $all ) - $fraction );
			}
		}
		$frac  = rtrim( $frac, '0' );
		$whole = ltrim( $whole, '0' );
		return ( '' === $whole ? '0' : $whole ) . ( '' === $frac ? '' : '.' . $frac );
	}

	/**
	 * Thousands separators.
	 *
	 * @param string $decimal Decimal string.
	 * @return string
	 */
	private function grouped( string $decimal ): string {
		$parts = explode( '.', $decimal );
		$whole = (string) preg_replace( '/\B(?=(\d{3})+$)/', ',', $parts[0] );
		return isset( $parts[1] ) ? $whole . '.' . $parts[1] : $whole;
	}

	/**
	 * Latin digits and separators → the page's digits.
	 *
	 * @param string $text Text with 0-9 "," ".".
	 * @return string
	 */
	private function digits_of( string $text ): string {
		if ( 'arab' !== $this->digits ) {
			return $text;
		}
		$map = array(
			','  => '٬',
			'.'  => '٫',
		);
		foreach ( self::ARABIC_DIGITS as $digit => $arabic ) {
			$map[ (string) $digit ] = $arabic;
		}
		return strtr( $text, $map );
	}
}
