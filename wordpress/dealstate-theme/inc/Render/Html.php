<?php
/**
 * HTML and JavaScript-compatible string helpers, matching packages/renderer/src/html.ts.
 *
 * @package DealState
 */

namespace DealState\Render;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Escaping, rich text, inline JSON and the few JavaScript conversions the view models rely on.
 */
final class Html {
	/** What JavaScript's String.prototype.trim() removes. */
	const JS_SPACE = '[\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]';

	/**
	 * Escapes the five HTML characters.
	 *
	 * @param string $value Text.
	 * @return string
	 */
	public static function escape( string $value ): string {
		return strtr(
			$value,
			array(
				'&' => '&amp;',
				'<' => '&lt;',
				'>' => '&gt;',
				'"' => '&quot;',
				"'" => '&#39;',
			)
		);
	}

	/**
	 * JavaScript's trim().
	 *
	 * @param string $value Text.
	 * @return string
	 */
	public static function trim( string $value ): string {
		return (string) preg_replace( '/^' . self::JS_SPACE . '+|' . self::JS_SPACE . '+$/u', '', $value );
	}

	/**
	 * Stored rich text (blank line = paragraph, line break = <br>) → safe HTML.
	 *
	 * @param string $value Text.
	 * @return string
	 */
	public static function rich_text( string $value ): string {
		$html = '';
		foreach ( preg_split( '/\n{2,}/', self::trim( $value ) ) as $paragraph ) {
			$paragraph = self::trim( $paragraph );
			if ( '' !== $paragraph ) {
				$html .= '<p>' . str_replace( "\n", '<br>', self::escape( $paragraph ) ) . '</p>';
			}
		}
		return $html;
	}

	/**
	 * JSON for an inline <script type="application/json">: cannot close the script element.
	 *
	 * @param mixed $value Value (assoc arrays are objects; use (object) array() for an empty object).
	 * @return string
	 */
	public static function inline_json( $value ): string {
		return strtr(
			self::json( $value ),
			array(
				'<' => '\u003c',
				'>' => '\u003e',
				'&' => '\u0026',
			)
		);
	}

	/**
	 * JSON as JavaScript's JSON.stringify() writes it.
	 *
	 * @param mixed $value Value.
	 * @return string
	 */
	public static function json( $value ): string {
		return self::shortest_floats(
			static function () use ( $value ) {
				return (string) json_encode( // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- runs outside WordPress too (parity tests); output must match the JS runtime byte for byte.
					$value,
					JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS | JSON_THROW_ON_ERROR
				);
			}
		);
	}

	/**
	 * Runs $fn with floats printed in their shortest round-trip form, as JavaScript does, whatever the host's
	 * serialize_precision is.
	 *
	 * @param callable $fn Function.
	 * @return string
	 */
	private static function shortest_floats( callable $fn ): string {
		$previous = ini_get( 'serialize_precision' );
		if ( '-1' === $previous ) {
			return $fn();
		}
		ini_set( 'serialize_precision', '-1' ); // phpcs:ignore WordPress.PHP.IniSet.Risky
		try {
			return $fn();
		} finally {
			ini_set( 'serialize_precision', (string) $previous ); // phpcs:ignore WordPress.PHP.IniSet.Risky
		}
	}

	/**
	 * A value as JavaScript's String() writes it.
	 *
	 * @param mixed $value Value.
	 * @return string
	 */
	public static function js_string( $value ): string {
		if ( is_bool( $value ) ) {
			return $value ? 'true' : 'false';
		}
		if ( null === $value ) {
			return 'null';
		}
		if ( is_float( $value ) ) {
			if ( is_nan( $value ) ) {
				return 'NaN';
			}
			if ( is_infinite( $value ) ) {
				return $value > 0 ? 'Infinity' : '-Infinity';
			}
			if ( floor( $value ) === $value && abs( $value ) < 1e21 ) {
				return number_format( $value, 0, '.', '' );
			}
			// Shortest round-trip form, which is what JavaScript prints.
			$text = self::shortest_floats(
				static function () use ( $value ) {
					return (string) json_encode( $value ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- runs outside WordPress too (parity tests); output must match the JS runtime byte for byte.
				}
			);
			if ( preg_match( '/^(-?[\d.]+)[eE]([+-]?)(\d+)$/', $text, $m ) ) {
				$text = $m[1] . 'e' . ( '-' === $m[2] ? '-' : '+' ) . $m[3];
			}
			return $text;
		}
		return (string) $value;
	}

	/**
	 * JavaScript's encodeURIComponent().
	 *
	 * @param string $value Text.
	 * @return string
	 */
	public static function encode_uri_component( string $value ): string {
		return strtr(
			rawurlencode( $value ),
			array(
				'%21' => '!',
				'%2A' => '*',
				'%27' => "'",
				'%28' => '(',
				'%29' => ')',
			)
		);
	}

	/**
	 * JavaScript's Number.prototype.toFixed() for the small numbers used here (coordinates).
	 *
	 * @param float $value  Number.
	 * @param int   $digits Decimals.
	 * @return string
	 */
	public static function to_fixed( $value, int $digits ): string {
		return sprintf( '%.' . $digits . 'F', $value );
	}
}
