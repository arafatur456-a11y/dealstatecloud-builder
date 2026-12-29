<?php
/**
 * Listing search on the server, matching packages/runtime/src/modules/listings.ts.
 *
 * @package DealState
 */

namespace DealState\Render;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * A filterable listings grid (listings-grid with filters on) takes its filters from the address
 * (?purpose=rent&city=Riyadh&beds=3&price=2000000&q=pool&sort=price_asc), as the runtime does. The server applies
 * them the same way (same matching, same order, same count), so the page arrives as the script would leave it:
 * search engines and visitors without JavaScript see the results, and the script changes nothing on load.
 */
final class Search {
	/** The runtime's FILTER_KEYS. */
	const KEYS = array( 'purpose', 'type', 'city', 'beds', 'baths', 'price', 'area', 'feature', 'q', 'sort' );

	/** The sort select's options (besides "newest", the empty value). */
	const SORTS = array( 'price_asc', 'price_desc', 'area_desc' );

	/** The bedrooms select's options. */
	const BEDS = array( 1, 2, 3, 4, 5 );

	/**
	 * The filters an address asks for: strings by key, only the known keys (already unslashed).
	 *
	 * @param array $get Query parameters ($_GET).
	 * @return array<string, string>
	 */
	public static function query( array $get ): array {
		$out = array();
		foreach ( self::KEYS as $key ) {
			$value = $get[ $key ] ?? '';
			if ( is_scalar( $value ) && '' !== (string) $value ) {
				$out[ $key ] = mb_substr( (string) $value, 0, 200 );
			}
		}
		return $out;
	}

	/**
	 * The form's values once the runtime has copied the address into it: a select keeps a value only if it is
	 * one of its options (a browser ignores any other), the purpose select exists only when the listings have
	 * both purposes, and a search box drops line breaks.
	 *
	 * @param array $query  From query().
	 * @param array $facets The page's facets (Site::facets()).
	 * @return array{purpose: string, type: string, city: string, beds: string, baths: string, price: string, area: string, feature: string, q: string, sort: string}
	 */
	public static function form( array $query, array $facets ): array {
		$values = static function ( array $options ): array {
			return array_map( 'strval', array_column( $options, 'value' ) );
		};
		$pick   = static function ( string $key, array $allowed ) use ( $query ): string {
			$value = $query[ $key ] ?? '';
			return in_array( $value, $allowed, true ) ? $value : '';
		};
		return array(
			'purpose' => ! empty( $facets['hasPurposes'] ) ? $pick( 'purpose', $values( $facets['purposes'] ) ) : '',
			'type'    => $pick( 'type', $values( $facets['types'] ) ),
			'city'    => $pick( 'city', $values( $facets['cities'] ) ),
			'beds'    => $pick( 'beds', array_map( 'strval', self::BEDS ) ),
			'baths'   => $pick( 'baths', array_map( 'strval', self::BEDS ) ),
			'price'   => $pick( 'price', $values( $facets['prices'] ) ),
			'area'    => $pick( 'area', $values( $facets['areas'] ?? array() ) ),
			'feature' => $pick( 'feature', $values( $facets['features'] ?? array() ) ),
			'q'       => str_replace( array( "\r", "\n" ), '', $query['q'] ?? '' ),
			'sort'    => $pick( 'sort', self::SORTS ),
		);
	}

	/**
	 * The runtime's matches(): does a listing pass the filters?
	 *
	 * @param array $item {purpose, type, city, beds, price, area, features, text}.
	 * @param array $form From form().
	 * @return bool
	 */
	public static function matches( array $item, array $form ): bool {
		$beds  = (float) $form['beds'];
		$price = (float) $form['price'];
		if ( '' !== $form['purpose'] && $item['purpose'] !== $form['purpose'] ) {
			return false;
		}
		if ( '' !== $form['type'] && $item['type'] !== $form['type'] ) {
			return false;
		}
		if ( '' !== $form['city'] && $item['city'] !== $form['city'] ) {
			return false;
		}
		if ( $beds && $item['beds'] < $beds ) {
			return false;
		}
		$baths = (float) ( $form['baths'] ?? 0 );
		if ( $baths && ( $item['baths'] ?? 0 ) < $baths ) {
			return false;
		}
		if ( $price && $item['price'] > $price ) {
			return false;
		}
		$area = (float) ( $form['area'] ?? 0 );
		if ( $area && $item['area'] < $area ) {
			return false;
		}
		if ( '' !== ( $form['feature'] ?? '' ) && ! in_array( $form['feature'], $item['features'] ?? array(), true ) ) {
			return false;
		}
		if ( '' !== $form['q'] && false === mb_strpos( $item['text'], self::lower( self::trim( $form['q'] ) ) ) ) {
			return false;
		}
		return true;
	}

	/**
	 * The runtime's compare(): the order for a sort, ties kept in page order.
	 *
	 * @param string $sort Sort.
	 * @return callable
	 */
	public static function compare( string $sort ): callable {
		switch ( $sort ) {
			case 'price_asc':
				return static function ( $a, $b ) {
					return ( $a['price'] <=> $b['price'] ) ?: $a['order'] <=> $b['order'];
				};
			case 'price_desc':
				return static function ( $a, $b ) {
					return ( $b['price'] <=> $a['price'] ) ?: $a['order'] <=> $b['order'];
				};
			case 'area_desc':
				return static function ( $a, $b ) {
					return ( $b['area'] <=> $a['area'] ) ?: $a['order'] <=> $b['order'];
				};
			default:
				return static function ( $a, $b ) {
					return $a['order'] <=> $b['order'];
				};
		}
	}

	/**
	 * Applies the address's filters to a filterable grid: its listings in the chosen order, the others hidden,
	 * and the form, count and empty state as the runtime shows them.
	 *
	 * @param array  $data   The section's view data (with source: property views).
	 * @param array  $facets The page's facets.
	 * @param array  $query  From query().
	 * @param array  $texts  Each listing's card text (its textContent), in source order.
	 * @param Locale $locale Locale.
	 * @return array{data: array, facets: array}
	 */
	public static function apply( array $data, array $facets, array $query, array $texts, Locale $locale ): array {
		$form    = self::form( $query, $facets );
		$entries = array();
		foreach ( array_values( (array) ( $data['source'] ?? array() ) ) as $index => $view ) {
			$entries[] = array(
				'view'    => $view,
				'purpose' => (string) $view['purpose'],
				'type'    => (string) $view['type'],
				'city'    => (string) $view['cityKey'],
				'beds'    => (float) $view['bedrooms'],
				'baths'   => (float) ( $view['bathroomsValue'] ?? 0 ),
				'price'   => (float) $view['priceValue'],
				'area'    => (float) $view['areaValue'],
				'features' => array_values( array_filter( explode( ' ', (string) ( $view['featureKeys'] ?? '' ) ) ) ),
				'order'   => $index,
				'text'    => self::lower( $texts[ $index ] ?? '' ),
			);
		}
		usort( $entries, self::compare( $form['sort'] ) );
		$shown  = 0;
		$source = array();
		foreach ( $entries as $entry ) {
			$view = $entry['view'];
			if ( self::matches( $entry, $form ) ) {
				++$shown;
			} else {
				$view['hidden'] = true;
			}
			$source[] = $view;
		}
		$data['source'] = $source;

		foreach ( array( 'purpose' => 'purposes', 'type' => 'types', 'city' => 'cities', 'price' => 'prices', 'beds' => 'beds', 'baths' => 'baths', 'area' => 'areas', 'feature' => 'features' ) as $key => $list ) {
			foreach ( $facets[ $list ] ?? array() as $i => $option ) {
				if ( '' !== $form[ $key ] && (string) $option['value'] === $form[ $key ] ) {
					$facets[ $list ][ $i ]['selected'] = true;
				}
			}
		}
		$facets['sortIs']     = '' !== $form['sort'] ? array( $form['sort'] => true ) : array();
		$facets['q']          = $form['q'];
		$facets['none']       = 0 === $shown;
		$facets['countLabel'] = 1 === $shown
			? $locale->t( 'listings.one', array( 'count' => $locale->number( $shown ) ) )
			: $locale->t( 'listings.count', array( 'count' => $locale->number( $shown ) ) );
		return array(
			'data'   => $data,
			'facets' => $facets,
		);
	}

	/**
	 * Each listing card's text in a rendered grid, as the browser's textContent gives it.
	 *
	 * @param string $html The section's HTML.
	 * @return string[]
	 */
	public static function card_texts( string $html ): array {
		preg_match_all( '~<li class="c-listing(?: [^"]*)?"[^>]*>(.*?)</li>~s', $html, $m );
		return array_map(
			static function ( $inner ) {
				return html_entity_decode( strip_tags( $inner ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.strip_tags_strip_tags -- text of the theme's own rendered card markup, for matching only; never output.
			},
			$m[1]
		);
	}

	/**
	 * JavaScript's toLowerCase().
	 *
	 * @param string $text Text.
	 * @return string
	 */
	private static function lower( string $text ): string {
		return mb_strtolower( $text, 'UTF-8' );
	}

	/**
	 * JavaScript's trim(): Unicode spaces and line ends.
	 *
	 * @param string $text Text.
	 * @return string
	 */
	private static function trim( string $text ): string {
		return (string) preg_replace( '/^[\s\p{Z}\x{FEFF}]+|[\s\p{Z}\x{FEFF}]+$/u', '', $text );
	}
}
