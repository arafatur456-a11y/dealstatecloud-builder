<?php
/**
 * Renders a design's Mustache templates, the same files and the same way as the Node renderer.
 *
 * @package DealState
 */

namespace DealState;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * One design's templates (dist/designs/<id>/templates.json, written by `npm run build:theme`).
 *
 * The views are data as the Node renderer builds them; view() turns decoded JSON into values that mustache.php
 * treats exactly as mustache.js does. tests/parity.php checks the result against mustache.js for every view
 * of every demo.
 */
final class Templates {
	/** @var array<string, self> */
	private static $loaded = array();

	/** @var \Mustache\Engine */
	private $engine;

	/** @var array<string, string> */
	private $sections;

	/** @var array<string, string> */
	private $partials;

	/**
	 * @param array<string, string> $sections Section type => Mustache source.
	 * @param array<string, string> $partials Partial name => Mustache source ("header", "core/header", …).
	 */
	public function __construct( array $sections, array $partials ) {
		$this->sections = $sections;
		$this->partials = $partials;
		$this->engine   = new \Mustache\Engine(
			array(
				'partials'                 => $partials,
				'escape'                   => array( self::class, 'escape' ),
				// The templates hold no lambdas; a string that names a PHP function is only a string.
				'lambdas'                  => false,
				'strict_callables'         => true,
				'buggy_property_shadowing' => false,
			)
		);
	}

	/**
	 * The templates of a design shipped in dist/.
	 *
	 * @param string $design Design id.
	 * @param string $dist   The dist folder.
	 * @return self
	 * @throws \RuntimeException When the design is not built.
	 */
	public static function design( string $design, string $dist ): self {
		if ( ! preg_match( '/^[a-z0-9-]+$/', $design ) ) {
			throw new \RuntimeException( 'Invalid design id' );
		}
		if ( ! isset( self::$loaded[ $design ] ) ) {
			$file = $dist . '/designs/' . $design . '/templates.json';
			if ( ! is_readable( $file ) ) {
				throw new \RuntimeException( "Design {$design} is not built (npm run build:theme)" ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- developer message about bundled templates; this class also runs outside WordPress (parity tests).
			}
			$data                     = json_decode( (string) file_get_contents( $file ), true, 512, JSON_THROW_ON_ERROR );
			self::$loaded[ $design ] = new self( $data['sections'], $data['partials'] );
		}
		return self::$loaded[ $design ];
	}

	/**
	 * Whether the design has markup for a section type.
	 *
	 * @param string $type Section type.
	 * @return bool
	 */
	public function has_section( string $type ): bool {
		return isset( $this->sections[ $type ] );
	}

	/**
	 * Renders a section.
	 *
	 * @param string $type Section type.
	 * @param mixed  $view The section's view, from view().
	 * @return string HTML.
	 * @throws \RuntimeException For an unknown section type.
	 */
	public function section( string $type, $view ): string {
		if ( ! isset( $this->sections[ $type ] ) ) {
			throw new \RuntimeException( "No markup for section {$type}" ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- developer message about bundled templates; this class also runs outside WordPress (parity tests).
		}
		return $this->engine->render( $this->sections[ $type ], $view );
	}

	/**
	 * Renders a partial ("header", "footer", "layout", "core/sprite", …).
	 *
	 * @param string $name Partial name.
	 * @param mixed  $view View, from view().
	 * @return string HTML.
	 * @throws \RuntimeException For an unknown partial.
	 */
	public function partial( string $name, $view ): string {
		if ( ! isset( $this->partials[ $name ] ) ) {
			throw new \RuntimeException( "No partial {$name}" ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- developer message about bundled templates; this class also runs outside WordPress (parity tests).
		}
		return $this->engine->render( $this->partials[ $name ], $view );
	}

	/**
	 * The same escaping as the Node renderer (packages/renderer/src/html.ts): these five characters only, so
	 * URLs keep their "/" and "=".
	 *
	 * @param mixed $value Value printed by {{name}}.
	 * @return string
	 */
	public static function escape( $value ): string {
		return strtr(
			self::text( $value ),
			array(
				'&'  => '&amp;',
				'<'  => '&lt;',
				'>'  => '&gt;',
				'"'  => '&quot;',
				"'"  => '&#39;',
			)
		);
	}

	/**
	 * A value as JavaScript prints it in a template.
	 *
	 * @param mixed $value Value.
	 * @return string
	 */
	public static function text( $value ): string {
		if ( is_bool( $value ) ) {
			return $value ? 'true' : 'false';
		}
		if ( is_float( $value ) ) {
			if ( floor( $value ) === $value && abs( $value ) < 1e15 ) {
				return (string) (int) $value;
			}
			return (string) json_encode( $value ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- runs outside WordPress too (parity tests); output must match the JS runtime byte for byte.
		}
		return (string) $value;
	}

	/**
	 * Decoded JSON (objects as stdClass) → a view mustache.php renders like mustache.js.
	 *
	 * @param mixed         $value Decoded JSON.
	 * @param callable|null $map   Applied to every string first (the demo uses it to point media at the theme).
	 * @return mixed
	 */
	public static function view( $value, ?callable $map = null ) {
		if ( is_array( $value ) ) {
			if ( ! $value ) {
				return array();
			}
			return new ViewList(
				array_map(
					static function ( $item ) use ( $map ) {
						return self::view( $item, $map );
					},
					$value
				)
			);
		}
		if ( $value instanceof \stdClass ) {
			foreach ( get_object_vars( $value ) as $key => $item ) {
				$value->$key = self::view( $item, $map );
			}
			return $value;
		}
		if ( is_string( $value ) ) {
			if ( $map ) {
				$value = $map( $value );
			}
			return '0' === $value ? new ViewString( '0' ) : $value;
		}
		return $value;
	}

	/**
	 * A view from JSON text.
	 *
	 * @param string        $json JSON.
	 * @param callable|null $map  See view().
	 * @return mixed
	 */
	public static function view_from_json( string $json, ?callable $map = null ) {
		return self::view( json_decode( $json, false, 512, JSON_THROW_ON_ERROR ), $map );
	}
}
