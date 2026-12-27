<?php
/**
 * A section's stored data → what its template receives, matching packages/renderer/src/section-vm.ts.
 *
 * @package DealState
 */

namespace DealState\Render;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Field by field, by the kind the design's manifest gives it (see the table in section-vm.ts).
 */
final class SectionView {
	/**
	 * @var array Context: locale (Locale), media (Media), config, content, uid, project (view model or null),
	 *            property (slug or null), agent (slug or null), endpoint (lead form action).
	 */
	private $ctx;

	/**
	 * @param array $ctx See $ctx.
	 */
	private function __construct( array $ctx ) {
		$this->ctx = $ctx;
	}

	/**
	 * The section's view model.
	 *
	 * @param array $def  Section definition from the manifest (fields, defaults).
	 * @param array $data The section's stored data.
	 * @param array $ctx  See $ctx.
	 * @return array
	 */
	public static function build( array $def, array $data, array $ctx ): array {
		$view   = new self( $ctx );
		$merged = array_merge( (array) ( $def['defaults'] ?? array() ), $data );
		$out    = array();
		foreach ( $def['fields'] as $key => $field ) {
			if ( array_key_exists( $key, $merged ) ) {
				$view->field( (string) $key, $field, $merged[ $key ], $out, $ctx['uid'] );
			}
		}
		return $out;
	}

	/**
	 * Site paths get the language prefix ("/projects" → "/en/projects/").
	 *
	 * @param string $href Link.
	 * @return string
	 */
	private function link_href( string $href ): string {
		if ( 0 === strpos( $href, '/' ) && 0 !== strpos( $href, '/media/' ) && ! preg_match( '#^/(en|ar)(/|$)#', $href ) ) {
			// A query or anchor stays after the trailing slash: /properties?type=villa → /ar/properties/?type=villa.
			$cut  = strcspn( $href, '?#' );
			$path = substr( $href, 0, $cut );
			$rest = (string) substr( $href, $cut );
			return '/' . $this->ctx['locale']->lang . ( '/' === substr( $path, -1 ) ? $path : $path . '/' ) . $rest;
		}
		return $href;
	}

	/**
	 * The page language's text of a localized value.
	 *
	 * @param mixed $value Value.
	 * @return string
	 */
	private function localized( $value ): string {
		if ( is_array( $value ) ) {
			return Html::js_string( $value[ $this->ctx['locale']->lang ] ?? '' );
		}
		return $value ? Html::js_string( $value ) : ( null === $value ? '' : Html::js_string( $value ) );
	}

	/**
	 * Projects or properties a "ref" field picks.
	 *
	 * @param array $field Field definition.
	 * @param mixed $value Stored value (ids, filter, sort, limit).
	 * @return array
	 */
	private function resolve_ref( array $field, $value ): array {
		$ref     = is_array( $value ) ? $value : array();
		$filter  = isset( $ref['filter'] ) && is_array( $ref['filter'] ) ? $ref['filter'] : array();
		$matches = static function ( array $item ) use ( $filter ) {
			foreach ( $filter as $key => $expected ) {
				$actual = $item[ $key ] ?? null;
				if ( is_string( $expected ) && false !== strpos( $expected, '|' ) ) {
					// "available|reserved" matches either value.
					if ( ! in_array( Html::js_string( $actual ?? 'undefined' ), explode( '|', $expected ), true ) ) {
						return false;
					}
				} elseif ( $actual !== $expected ) {
					return false;
				}
			}
			return true;
		};
		$pick    = static function ( array $items, callable $ids ) use ( $ref, $matches ) {
			if ( ! empty( $ref['ids'] ) ) {
				$list = array();
				foreach ( $ref['ids'] as $wanted ) {
					foreach ( $items as $item ) {
						if ( in_array( $wanted, $ids( $item ), true ) ) {
							$list[] = $item;
							break;
						}
					}
				}
				return $list;
			}
			return array_values( array_filter( $items, $matches ) );
		};
		$limit   = $ref['limit'] ?? $field['maxItems'] ?? null;
		$content = $this->ctx['content'];
		$locale  = $this->ctx['locale'];
		$media   = $this->ctx['media'];
		if ( 'projects' === $field['collection'] ) {
			$list = $pick(
				$content['projects'],
				static function ( $p ) {
					return array( $p['slug'] );
				}
			);
			return array_map(
				static function ( $p ) use ( $locale, $media ) {
					return ContentViews::project( $p, $locale, $media );
				},
				null === $limit ? $list : array_slice( $list, 0, (int) $limit )
			);
		}
		$list  = $pick(
			$content['properties'],
			static function ( $p ) {
				return array( $p['property_id'], $p['slug'] );
			}
		);
		$sort  = $ref['sort'] ?? null;
		$price = static function ( $p ) {
			return $p['price_sar'];
		};
		if ( 'price_asc' === $sort ) {
			usort(
				$list,
				static function ( $a, $b ) use ( $price ) {
					return $price( $a ) <=> $price( $b );
				}
			);
		} elseif ( 'price_desc' === $sort ) {
			usort(
				$list,
				static function ( $a, $b ) use ( $price ) {
					return $price( $b ) <=> $price( $a );
				}
			);
		} elseif ( 'featured' === $sort ) {
			usort(
				$list,
				static function ( $a, $b ) {
					return (int) ! empty( $b['featured'] ) <=> (int) ! empty( $a['featured'] );
				}
			);
		} elseif ( 'newest' === $sort ) {
			$list = array_reverse( $list );
		}
		return array_map(
			static function ( $p ) use ( $locale, $media ) {
				return ContentViews::property( $p, $locale, $media );
			},
			null === $limit ? $list : array_slice( $list, 0, (int) $limit )
		);
	}

	/**
	 * One field into $out.
	 *
	 * @param string $key   Field key.
	 * @param array  $field Field definition.
	 * @param mixed  $value Stored value.
	 * @param array  $out   View being built.
	 * @param string $path  Id prefix for forms inside lists.
	 */
	private function field( string $key, array $field, $value, array &$out, string $path ): void {
		$locale = $this->ctx['locale'];
		$media  = $this->ctx['media'];
		$plain  = static function ( $v ) {
			return null === $v ? '' : Html::js_string( $v );
		};
		$localized_field = ! empty( $field['localized'] );
		switch ( $field['kind'] ) {
			case 'text':
				$out[ $key ] = $localized_field ? $this->localized( $value ) : $plain( $value );
				return;
			case 'richtext':
				$out[ $key ] = Html::rich_text( $localized_field ? $this->localized( $value ) : $plain( $value ) );
				return;
			case 'image':
				$out[ $key ] = $media->url( $value );
				return;
			case 'images':
				$images = array();
				foreach ( array_values( is_array( $value ) ? $value : array() ) as $index => $ref ) {
					$images[] = array(
						'src'   => $media->url( $ref ),
						'index' => $index + 1,
					);
				}
				$out[ $key ] = $images;
				return;
			case 'link':
				$out[ $key ] = is_array( $value )
					? array(
						'label'    => $localized_field ? $this->localized( $value['label'] ?? null ) : Html::js_string( $value['label'] ?? 'undefined' ),
						'href'     => $this->link_href( (string) $value['href'] ),
						'external' => (bool) preg_match( '/^https:/', (string) $value['href'] ),
					)
					: null;
				return;
			case 'number':
				$out[ $key ]         = $value;
				$out[ $key . 'Fmt' ] = is_int( $value ) || is_float( $value ) ? $locale->number( $value, 2 ) : '';
				return;
			case 'select':
				$out[ $key ]        = $value;
				$out[ $key . 'Is' ] = $value ? array( Html::js_string( $value ) => true ) : new \stdClass();
				return;
			case 'ref':
				$list                  = $this->resolve_ref( $field, $value );
				$out[ $key ]           = $list;
				$out[ $key . 'Count' ] = count( $list );
				return;
			case 'form':
				$form        = is_string( $value ) ? ( $this->ctx['config']['forms'][ $value ] ?? null ) : null;
				$project     = $this->ctx['project'];
				$out[ $key ] = $form
					? FormView::build(
						$value,
						$form,
						array(
							'idPrefix' => $path,
							'project'  => $project
								? array(
									'slug'      => $project['slug'],
									'unitTypes' => $project['unitTypes'],
								)
								: null,
							'property' => $this->ctx['property'] ?? null,
							'agent'    => $this->ctx['agent'] ?? null,
							'content'  => $this->ctx['content'],
						),
						$locale,
						$this->ctx['endpoint'] ?? FormView::LEAD_ENDPOINT
					)
					: null;
				return;
			case 'list':
				$items = array_values( is_array( $value ) ? $value : array() );
				$list  = array();
				foreach ( $items as $index => $item ) {
					$item_out = array(
						'index' => $index + 1,
						'first' => 0 === $index,
						'last'  => count( $items ) - 1 === $index,
					);
					foreach ( $field['item'] as $item_key => $item_field ) {
						if ( is_array( $item ) && array_key_exists( $item_key, $item ) ) {
							$this->field( (string) $item_key, $item_field, $item[ $item_key ], $item_out, $path . '-' . ( $index + 1 ) );
						}
					}
					$list[] = $item_out;
				}
				$out[ $key ] = $list;
				return;
			default:
				$out[ $key ] = $value;
		}
	}
}
