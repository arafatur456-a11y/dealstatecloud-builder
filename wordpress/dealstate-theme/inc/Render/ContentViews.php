<?php
/**
 * Projects and properties as templates see them, matching packages/renderer/src/content-vm.ts.
 *
 * @package DealState
 */

namespace DealState\Render;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * One language, formatted numbers, ready URLs. Inputs are the site's content as decoded JSON (assoc arrays) in
 * the shape of @dsb/schema's Project and Property.
 */
final class ContentViews {
	/** Property types where bedroom and bathroom counts mean nothing. */
	const NO_ROOMS = array( 'land', 'farm', 'warehouse', 'shop', 'building' );

	/**
	 * "/en/" or "/en/projects/x/".
	 *
	 * @param string $lang Language.
	 * @param string $path Path inside the language.
	 * @return string
	 */
	public static function page_url( string $lang, string $path = '' ): string {
		$path = (string) preg_replace( '#^/|/$#', '', $path );
		return '/' . $lang . '/' . ( '' !== $path ? $path . '/' : '' );
	}

	/**
	 * Bedrooms across a project's unit types: "2–4", or one number.
	 *
	 * @param int[]  $beds   Bedrooms of each unit type.
	 * @param Locale $locale Locale.
	 * @return string
	 */
	private static function bedrooms_range( array $beds, Locale $locale ): string {
		if ( ! $beds ) {
			return '';
		}
		$low  = min( $beds );
		$high = max( $beds );
		return $low === $high ? $locale->number( $low ) : $locale->number( $low ) . '–' . $locale->number( $high );
	}

	/**
	 * "near_park" → "Near park".
	 *
	 * @param string $key Key.
	 * @return string
	 */
	public static function humanize( string $key ): string {
		$text = (string) preg_replace( '/[_-]+/', ' ', $key );
		return (string) preg_replace_callback(
			'/^[A-Za-z0-9_]/',
			static function ( $m ) {
				return strtoupper( $m[0] );
			},
			$text
		);
	}

	/**
	 * "district, city" in the language's list style.
	 *
	 * @param array  $item Project or property.
	 * @param string $lang Language.
	 * @return string
	 */
	private static function location( array $item, string $lang ): string {
		$parts = array_values(
			array_filter(
				array( $item['district'][ $lang ] ?? '', $item['city'][ $lang ] ?? '' ),
				static function ( $part ) {
					return '' !== $part && null !== $part;
				}
			)
		);
		return implode( 'ar' === $lang ? '، ' : ', ', $parts );
	}

	/**
	 * An OpenStreetMap embed showing a point and a link to the full map.
	 *
	 * @param array $geo  {lat, lng}.
	 * @param float $span Degrees shown either side of the point.
	 * @return array{embed: string, link: string}
	 */
	private static function map_embed( array $geo, float $span ): array {
		$box = array_map(
			static function ( $n ) {
				return Html::to_fixed( $n, 5 );
			},
			array( $geo['lng'] - $span, $geo['lat'] - $span * 0.6, $geo['lng'] + $span, $geo['lat'] + $span * 0.6 )
		);
		$lat = Html::js_string( $geo['lat'] );
		$lng = Html::js_string( $geo['lng'] );
		return array(
			'embed' => 'https://www.openstreetmap.org/export/embed.html?bbox=' . implode( '%2C', $box ) . '&layer=mapnik&marker=' . Html::to_fixed( $geo['lat'], 5 ) . '%2C' . Html::to_fixed( $geo['lng'], 5 ),
			'link'  => 'https://www.openstreetmap.org/?mlat=' . $lat . '&mlon=' . $lng . '#map=14/' . $lat . '/' . $lng,
		);
	}

	/**
	 * A project's view model.
	 *
	 * @param array  $project Project.
	 * @param Locale $locale  Locale.
	 * @param Media  $media   Media.
	 * @return array
	 */
	public static function project( array $project, Locale $locale, Media $media ): array {
		$lang       = $locale->lang;
		$unit_types = array();
		foreach ( $project['unitTypes'] as $type ) {
			$units = array_values(
				array_filter(
					$project['units'],
					static function ( $unit ) use ( $type ) {
						return $unit['type'] === $type['id'];
					}
				)
			);
			$prices = array_values( array_filter( array_column( $units, 'price_sar' ), static function ( $p ) {
				return $p > 0;
			} ) );
			$areas  = array_values( array_filter( array_column( $units, 'area_sqm' ), static function ( $a ) {
				return $a > 0;
			} ) );
			$from      = $prices ? min( $prices ) : 0;
			$available = count(
				array_filter(
					$units,
					static function ( $unit ) {
						return 'available' === $unit['status'];
					}
				)
			);
			$area_label = '';
			if ( $areas ) {
				$low        = min( $areas );
				$high       = max( $areas );
				$area_label = $locale->number( $low ) . ( $high != $low ? '–' . $locale->number( $high ) : '' ) . ' ' . $locale->t( 'sqm' ); // phpcs:ignore Universal.Operators.StrictComparisons
			}
			$unit_types[] = array(
				'id'             => $type['id'],
				'label'          => $type['label'][ $lang ],
				'bedrooms'       => $type['bedrooms'],
				'bedroomsLabel'  => 0 === $type['bedrooms'] ? $locale->t( 'studio' ) : $locale->plural( 'bedrooms', (int) $type['bedrooms'] ),
				'floorplan'      => $media->url( $type['floorplan'] ?? null ),
				'fromPrice'      => $from,
				'fromPriceLabel' => $from ? $locale->t( 'from', array( 'price' => $locale->price( $from ) ) ) : '',
				'areaLabel'      => $area_label,
				'available'      => $available,
				'total'            => count( $units ),
				'totalLabel'       => $locale->number( count( $units ) ),
				'availableCount'   => $locale->number( $available ),
				'availablePercent' => $units ? (int) round( $available / count( $units ) * 100 ) : 0,
				'availableLabel' => $locale->plural( 'availableUnits', $available ),
				'soldOut'        => count( $units ) > 0 && 0 === $available,
			);
		}
		$type_label = array_column( $unit_types, 'label', 'id' );
		$type_beds  = array_column( $unit_types, 'bedroomsLabel', 'id' );
		$counts     = array(
			'available' => 0,
			'reserved'  => 0,
			'sold'      => 0,
		);
		$units      = array();
		foreach ( $project['units'] as $unit ) {
			$counts[ $unit['status'] ] = ( $counts[ $unit['status'] ] ?? 0 ) + 1;
			$status_label              = $locale->t( 'unit.' . $unit['status'] );
			$label                     = $type_label[ $unit['type'] ] ?? $unit['type'];
			$parts                     = array(
				$unit['id'],
				$label,
				$locale->number( $unit['area_sqm'] ) . ' ' . $locale->t( 'sqm' ),
				'available' === $unit['status'] && ! empty( $unit['price_sar'] ) ? $locale->price( $unit['price_sar'] ) : $status_label,
			);
			$units[]                   = array(
				'id'          => $unit['id'],
				'type'        => $unit['type'],
				'typeLabel'   => $label,
				'status'      => $unit['status'],
				'statusLabel' => $status_label,
				'floor'       => $unit['floor'] ?? null,
				'area'        => $locale->number( $unit['area_sqm'] ),
				'price'       => ! empty( $unit['price_sar'] ) ? $locale->price( $unit['price_sar'] ) : '',
				'priceValue'    => $unit['price_sar'],
				'floorLabel'    => isset( $unit['floor'] ) ? $locale->number( $unit['floor'] ) : '',
				'bedroomsLabel' => $type_beds[ $unit['type'] ] ?? '',
				'isAvailable'   => 'available' === $unit['status'],
				'label'       => implode( ' · ', array_map( array( Html::class, 'js_string' ), $parts ) ),
				'floorplan'   => $media->url( $unit['floorplan'] ?? null ),
			);
		}
		$unit_by_id = array_column( $units, null, 'id' );
		$progress   = array();
		$steps      = count( $project['progress'] );
		foreach ( $project['progress'] as $index => $step ) {
			$progress[] = array(
				'date'         => $locale->period( $step['date'] ),
				'percent'      => $step['percent'],
				'percentLabel' => $locale->number( $step['percent'] ) . '%',
				'caption'      => $step['caption'][ $lang ],
				'media'        => array_map( array( $media, 'url' ), $step['media'] ),
				'cover'        => $media->url( $step['media'][0] ?? null ),
				'latest'       => $index === $steps - 1,
			);
		}
		if ( isset( $project['starting_price_sar'] ) ) {
			$starting = $project['starting_price_sar'];
		} elseif ( $unit_types ) {
			$from_prices = array_values( array_filter( array_column( $unit_types, 'fromPrice' ) ) );
			$starting    = $from_prices ? min( $from_prices ) : INF;
		} else {
			$starting = 0;
		}
		$finite      = is_finite( (float) $starting );
		$has_price   = $finite && $starting > 0;
		$plan_config = array(
			'defaultPrice' => $finite ? $starting : 0,
			'plans'        => array_map(
				static function ( $plan ) use ( $lang ) {
					return array(
						'name'       => $plan['name'][ $lang ],
						'milestones' => array_map(
							static function ( $m ) use ( $lang ) {
								return array(
									'label'   => $m['label'][ $lang ],
									'percent' => $m['percent'],
								);
							},
							$plan['milestones']
						),
					);
				},
				$project['paymentPlans']
			),
		);
		$name       = $project['name'][ $lang ];
		$gallery    = array();
		foreach ( $project['gallery'] as $index => $ref ) {
			$gallery[] = array(
				'src'     => $media->url( $ref ),
				'index'   => $index + 1,
				'caption' => $name . ' ' . $locale->number( $index + 1 ),
			);
		}
		$other_lang = 'ar' === $lang ? 'en' : 'ar';
		$brochures  = array();
		foreach ( $project['brochures'] as $brochure ) {
			$file = $media->url( $brochure['file'][ $lang ] ?? $brochure['file'][ $other_lang ] ?? null );
			if ( '' !== $file ) {
				$brochures[] = array(
					'label' => $brochure['label'][ $lang ],
					'file'  => $file,
					'gated' => $brochure['gated'],
				);
			}
		}
		$total = count( $units );
		$geo   = $project['geo'] ?? null;
		return array(
			'slug'               => $project['slug'],
			'url'                => self::page_url( $lang, 'projects/' . $project['slug'] ),
			'name'               => $name,
			'summary'            => $project['summary'][ $lang ],
			'descriptionHtml'    => Html::rich_text( $project['description'][ $lang ] ),
			'status'             => $project['status'],
			'statusLabel'        => $locale->t( 'status.' . $project['status'] ),
			'city'               => $project['city'][ $lang ],
			'district'           => $project['district'][ $lang ],
			'location'           => self::location( $project, $lang ),
			'mapUrl'             => $geo ? 'https://www.google.com/maps/search/?api=1&query=' . Html::js_string( $geo['lat'] ) . ',' . Html::js_string( $geo['lng'] ) : '',
			'map'                => $geo ? self::map_embed( $geo, 0.02 ) : null,
			'handover'           => ! empty( $project['handover'] ) ? $locale->period( $project['handover'] ) : '',
			'handoverLabel'      => ! empty( $project['handover'] ) ? $locale->t( 'handover', array( 'date' => $locale->period( $project['handover'] ) ) ) : '',
			'cover'              => $media->url( $project['cover'] ?? null ),
			'gallery'            => $gallery,
			'hasGallery'         => count( $project['gallery'] ) > 0,
			'startingPrice'      => $has_price ? $locale->price( $starting ) : '',
			'startingPriceValue' => $has_price ? $starting : 0,
			'bedroomsRange'      => self::bedrooms_range( array_column( $unit_types, 'bedrooms' ), $locale ),
			'startingPriceLabel' => $has_price ? $locale->t( 'from', array( 'price' => $locale->price( $starting ) ) ) : '',
			'unitTypes'          => $unit_types,
			'hasUnitTypes'       => count( $unit_types ) > 0,
			'units'              => $units,
			'hasUnits'           => $total > 0,
			'statusLabels'       => array(
				'available' => $locale->t( 'unit.available' ),
				'reserved'  => $locale->t( 'unit.reserved' ),
				'sold'      => $locale->t( 'unit.sold' ),
			),
			'availability'       => array_merge(
				$counts,
				array(
					'total'          => $total,
					'availableLabel' => $locale->number( $counts['available'] ),
					'reservedLabel'  => $locale->number( $counts['reserved'] ),
					'soldLabel'      => $locale->number( $counts['sold'] ),
					'totalLabel'     => $locale->number( $total ),
					'label'          => $locale->plural( 'availableUnits', $counts['available'] ),
					'soldPercent'    => $total ? (int) round( $counts['sold'] / $total * 100 ) : 0,
				)
			),
			'masterplan'         => ! empty( $project['masterplan'] )
				? array(
					'image' => $media->url( $project['masterplan']['image'] ),
					'zones' => array_map(
						static function ( $zone ) use ( $unit_by_id ) {
							$unit = $unit_by_id[ $zone['unit'] ] ?? null;
							return array(
								'unit'   => $zone['unit'],
								'points' => $zone['polygon'],
								'status' => $unit['status'] ?? 'sold',
								'label'  => $unit['label'] ?? $zone['unit'],
							);
						},
						$project['masterplan']['zones']
					),
				)
				: null,
			'paymentPlans'       => array_map(
				static function ( $plan, $index ) use ( $lang, $locale ) {
					return array(
						'index'      => $index,
						'name'       => $plan['name'][ $lang ],
						'milestones' => array_map(
							static function ( $m ) use ( $lang, $locale ) {
								return array(
									'label'        => $m['label'][ $lang ],
									'percent'      => $m['percent'],
									'percentLabel' => $locale->number( $m['percent'], 2 ) . '%',
								);
							},
							$plan['milestones']
						),
					);
				},
				$project['paymentPlans'],
				array_keys( $project['paymentPlans'] )
			),
			'hasPaymentPlans'    => count( $project['paymentPlans'] ) > 0,
			'planConfigJson'     => Html::inline_json( $plan_config ),
			'priceOptions'       => array_values(
				array_map(
					static function ( $type ) {
						return array(
							'label' => $type['label'] . ' · ' . $type['fromPriceLabel'],
							'value' => $type['fromPrice'],
						);
					},
					array_filter(
						$unit_types,
						static function ( $type ) {
							return $type['fromPrice'] > 0;
						}
					)
				)
			),
			'progress'           => $progress,
			'hasProgress'        => count( $progress ) > 0,
			'latestProgress'     => $progress ? $progress[ count( $progress ) - 1 ] : null,
			'brochures'          => $brochures,
			'amenities'          => array_map(
				static function ( $key ) use ( $locale ) {
					return array(
						'key'   => $key,
						'label' => $locale->strings[ 'amenity.' . $key ] ?? self::humanize( $key ),
					);
				},
				$project['amenities']
			),
			'hasAmenities'       => count( $project['amenities'] ) > 0,
		);
	}

	/**
	 * A property's view model.
	 *
	 * @param array  $property Property.
	 * @param Locale $locale   Locale.
	 * @param Media  $media    Media.
	 * @return array
	 */
	public static function property( array $property, Locale $locale, Media $media ): array {
		$lang     = $locale->lang;
		$sqm      = ' ' . $locale->t( 'sqm' );
		$type     = $property['type'];
		$rooms    = ! in_array( $type, self::NO_ROOMS, true );
		$land     = $property['land_area_sqm'] ?? null;
		$gallery  = $property['gallery'];
		$facts    = array(
			array(
				'label' => $locale->t( 'fact.type' ),
				'value' => $locale->t( 'type.' . $type ),
			),
			array(
				'label' => $locale->t( 'fact.purpose' ),
				'value' => $locale->t( 'purpose.' . $property['purpose'] ),
			),
		);
		if ( $rooms ) {
			$facts[] = array(
				'label' => $locale->t( 'fact.bedrooms' ),
				'value' => $locale->number( $property['bedrooms'] ),
			);
			$facts[] = array(
				'label' => $locale->t( 'fact.bathrooms' ),
				'value' => $locale->number( $property['bathrooms'] ),
			);
		}
		$facts[] = array(
			'label' => $locale->t( 'fact.area' ),
			'value' => $locale->number( $property['area_sqm'] ) . $sqm,
		);
		if ( $land ) {
			$facts[] = array(
				'label' => $locale->t( 'fact.land' ),
				'value' => $locale->number( $land ) . $sqm,
			);
		}
		if ( ! empty( $property['garage'] ) ) {
			$facts[] = array(
				'label' => $locale->t( 'fact.garage' ),
				'value' => $locale->number( $property['garage'] ),
			);
		}
		$facts[] = array(
			'label' => $locale->t( 'fact.status' ),
			'value' => $locale->t( 'unit.' . $property['status'] ),
		);
		$images = static function ( array $refs, int $first ) use ( $media ) {
			$out = array();
			foreach ( array_values( $refs ) as $index => $ref ) {
				$out[] = array(
					'src'   => $media->url( $ref ),
					'index' => $index + $first,
				);
			}
			return $out;
		};
		$geo = $property['geo'] ?? null;
		$map = null;
		if ( $geo ) {
			$box = array_map(
				static function ( $n ) {
					return Html::to_fixed( $n, 5 );
				},
				array( $geo['lng'] - 0.01, $geo['lat'] - 0.006, $geo['lng'] + 0.01, $geo['lat'] + 0.006 )
			);
			$lat = Html::js_string( $geo['lat'] );
			$lng = Html::js_string( $geo['lng'] );
			$map = array(
				'embed' => 'https://www.openstreetmap.org/export/embed.html?bbox=' . implode( '%2C', $box ) . '&layer=mapnik&marker=' . Html::to_fixed( $geo['lat'], 5 ) . '%2C' . Html::to_fixed( $geo['lng'], 5 ),
				'link'  => "https://www.openstreetmap.org/?mlat={$lat}&mlon={$lng}#map=15/{$lat}/{$lng}",
			);
		}
		$period = $property['rent_period'] ?? null;
		return array(
			'id'              => $property['property_id'],
			'slug'            => $property['slug'],
			'url'             => self::page_url( $lang, 'properties/' . $property['slug'] ),
			'title'           => $property['title'][ $lang ],
			'descriptionHtml' => Html::rich_text( $property['description'][ $lang ] ),
			'purpose'         => $property['purpose'],
			'purposeLabel'    => $locale->t( 'purpose.' . $property['purpose'] ),
			'price'           => $locale->price( $property['price_sar'] ),
			'priceSuffix'     => $period ? $locale->t( 'rent.' . $period ) : '',
			'type'            => $type,
			'typeLabel'       => $locale->t( 'type.' . $type ),
			'status'          => $property['status'],
			'statusLabel'     => $locale->t( 'unit.' . $property['status'] ),
			'location'        => self::location( $property, $lang ),
			'bedrooms'        => $property['bedrooms'],
			'bedroomsLabel'   => 0 === $property['bedrooms'] ? $locale->t( 'studio' ) : $locale->plural( 'bedrooms', (int) $property['bedrooms'] ),
			'bathrooms'       => $locale->number( $property['bathrooms'] ),
			'bathroomsValue' => $property['bathrooms'],
			'area'            => $locale->number( $property['area_sqm'] ) . $sqm,
			'cover'           => $media->url( $gallery[0] ?? null ),
			'gallery'         => $images( $gallery, 1 ),
			'featured'        => $property['featured'],
			'project'         => $property['project'] ?? '',
			'priceValue'      => $property['price_sar'],
			'areaValue'       => $property['area_sqm'],
			'perAreaValue'    => $property['area_sqm'] > 0 ? (int) round( $property['price_sar'] / $property['area_sqm'] ) : 0,
			'perArea'         => $property['area_sqm'] > 0 ? $locale->price( (int) round( $property['price_sar'] / $property['area_sqm'] ) ) . '/' . $locale->t( 'sqm' ) : '',
			'featureKeys'     => implode( ' ', (array) $property['features'] ),
			'cityKey'         => $property['city']['en'],
			'city'            => $property['city'][ $lang ],
			'purposeIs'       => array( $property['purpose'] => true ),
			'statusIs'        => array( $property['status'] => true ),
			'closed'          => 'sold' === $property['status'] || 'rented' === $property['status'],
			'hasRooms'        => $rooms,
			'bathroomsLabel'  => $locale->plural( 'bathrooms', (int) $property['bathrooms'] ),
			'landArea'        => $land ? $locale->number( $land ) . $sqm : '',
			'facts'           => $facts,
			'features'        => array_map(
				static function ( $key ) use ( $locale ) {
					return array(
						'key'   => $key,
						'label' => $locale->strings[ 'feature.' . $key ] ?? self::humanize( $key ),
					);
				},
				$property['features']
			),
			'hasFeatures'     => count( $property['features'] ) > 0,
			'floorplans'      => $images( $property['floorplans'], 1 ),
			'hasFloorplans'   => count( $property['floorplans'] ) > 0,
			'galleryCount'    => count( $gallery ),
			'galleryLabel'    => $locale->t( 'photos', array( 'count' => $locale->number( count( $gallery ) ) ) ),
			'galleryRest'     => $images( array_slice( $gallery, 1, 4 ), 2 ),
			'whatsappText'    => Html::encode_uri_component(
				$locale->t(
					'whatsappAbout',
					array(
						'title' => $property['title'][ $lang ],
						'id'    => Html::js_string( $property['property_id'] ),
					)
				)
			),
			'video'           => $property['video'] ?? '',
			'map'             => $map,
		);
	}

	/**
	 * An agent's profile page view (the renderer's agentVM): details, figures, own active listings and areas.
	 *
	 * @param array   $agent      Agent (content.agents item).
	 * @param Locale  $locale     Locale.
	 * @param Media   $media      Media.
	 * @param array[] $properties The site's listings.
	 * @return array
	 */
	public static function agent( array $agent, Locale $locale, Media $media, array $properties ): array {
		$lang   = $locale->lang;
		$own    = array_values(
			array_filter(
				$properties,
				static function ( $p ) use ( $agent ) {
					return ( $p['agent'] ?? null ) === $agent['slug'];
				}
			)
		);
		$active = array_values(
			array_filter(
				$own,
				static function ( $p ) {
					return 'available' === $p['status'] || 'reserved' === $p['status'];
				}
			)
		);
		$count  = static function ( int $n ) use ( $locale ) {
			return 1 === $n ? $locale->t( 'listings.one' ) : $locale->t( 'listings.count', array( 'count' => $locale->number( $n ) ) );
		};
		$stats  = array(
			array(
				'key'   => 'listings',
				'value' => $locale->number( count( $active ) ),
				'label' => $locale->t( 'agent.statListings' ),
			),
		);
		if ( ! empty( $agent['closed_sar'] ) ) {
			$stats[] = array(
				'key'   => 'closed',
				'value' => $locale->t( 'agent.closedValue', array( 'amount' => $locale->number( round( $agent['closed_sar'] / 1000000 ) ) ) ),
				'label' => $locale->t( 'agent.statClosed' ),
			);
		}
		if ( isset( $agent['years'] ) ) {
			$stats[] = array(
				'key'   => 'years',
				'value' => $locale->number( $agent['years'] ),
				'label' => $locale->t( 'agent.statYears' ),
			);
		}
		if ( ! empty( $agent['response_minutes'] ) ) {
			$minutes = (int) $agent['response_minutes'];
			$stats[] = array(
				'key'   => 'response',
				'value' => $minutes < 60 ? $locale->plural( 'agent.minutes', $minutes ) : $locale->plural( 'agent.hours', (int) round( $minutes / 60 ) ),
				'label' => $locale->t( 'agent.statResponse' ),
			);
		}
		$name     = $agent['name'][ $lang ];
		$phone    = $agent['phone'] ?? '';
		$whatsapp = $agent['whatsapp'] ?? '';
		$email    = $agent['email'] ?? '';
		$fal      = $agent['fal'] ?? '';
		$areas    = array_values( (array) ( $agent['areas'] ?? array() ) );
		return array(
			'slug'          => $agent['slug'],
			'url'           => self::page_url( $lang, 'agents/' . $agent['slug'] ),
			'name'          => $name,
			'role'          => $agent['role'][ $lang ],
			'region'        => $agent['region'][ $lang ] ?? '',
			'bioHtml'       => Html::rich_text( $agent['bio'][ $lang ] ),
			'photo'         => $media->url( $agent['photo'] ),
			'fal'           => $fal,
			'falLabel'      => '' !== $fal ? $locale->t( 'agent.fal', array( 'fal' => $fal ) ) : '',
			'languages'     => $agent['languages'][ $lang ] ?? '',
			'phone'         => $phone,
			'phoneHref'     => '' !== $phone ? 'tel:' . $phone : '',
			'phoneDisplay'  => '' !== $phone ? Site::display_phone( $phone ) : '',
			'whatsappHref'  => '' !== $whatsapp
				? 'https://wa.me/' . preg_replace( '/[^\d]/', '', $whatsapp ) . '?text=' . Html::encode_uri_component( $locale->t( 'agent.whatsappText', array( 'name' => $name ) ) )
				: '',
			'email'         => $email,
			'emailHref'     => '' !== $email ? 'mailto:' . $email : '',
			'hasContact'    => '' !== $phone || '' !== $whatsapp || '' !== $email,
			'stats'         => $stats,
			'listings'      => array_map(
				static function ( $p ) use ( $locale, $media ) {
					return self::property( $p, $locale, $media );
				},
				$active
			),
			'hasListings'   => count( $active ) > 0,
			'listingsLabel' => $count( count( $active ) ),
			'closedCount'   => count( $own ) - count( $active ),
			'areas'         => array_map(
				static function ( $area ) use ( $lang, $media, $properties, $count ) {
					$homes = count(
						array_filter(
							$properties,
							static function ( $p ) use ( $area ) {
								return ( $p['district']['en'] ?? null ) === $area['name']['en'];
							}
						)
					);
					return array(
						'name'       => $area['name'][ $lang ],
						'city'       => $area['city'][ $lang ] ?? '',
						'image'      => $media->url( $area['image'] ?? null ),
						'url'        => self::page_url( $lang, 'properties' ) . '?q=' . Html::encode_uri_component( $area['name'][ $lang ] ),
						'homes'      => $homes,
						'homesLabel' => $count( $homes ),
					);
				},
				$areas
			),
			'hasAreas'      => count( $areas ) > 0,
		);
	}
	/**
	 * Where a point sits on a design's world map, in percent (the renderer's mapPoint): equirectangular,
	 * longitudes -180…180 and latitudes 80…-60.
	 *
	 * @param array $geo {lat, lng}.
	 * @return array{x: float|int, y: float|int}
	 */
	public static function map_point( array $geo ): array {
		$lat   = min( 80, max( -60, (float) $geo['lat'] ) );
		$round = static function ( float $n ) {
			$r = round( $n * 100 ) / 100;
			return floor( $r ) === $r ? (int) $r : $r;
		};
		return array(
			'x' => $round( ( ( (float) $geo['lng'] + 180 ) / 360 ) * 100 ),
			'y' => $round( ( ( 80 - $lat ) / 140 ) * 100 ),
		);
	}

	/**
	 * A country (market) page view (the renderer's countryVM).
	 *
	 * @param array  $country    Country.
	 * @param Locale $locale     Locale.
	 * @param Media  $media      Media.
	 * @param array  $properties The site's listings.
	 * @param array  $projects   The site's projects.
	 * @return array
	 */
	public static function country( array $country, Locale $locale, Media $media, array $properties, array $projects ): array {
		$lang     = $locale->lang;
		$cities   = array_values( (array) ( $country['cities'] ?? array() ) );
		$names    = array_map(
			static function ( $city ) {
				return $city['name']['en'];
			},
			$cities
		);
		$listings = array_values(
			array_filter(
				$properties,
				static function ( $p ) use ( $names ) {
					return in_array( $p['city']['en'], $names, true ) && ( 'available' === $p['status'] || 'reserved' === $p['status'] );
				}
			)
		);
		$own      = array_values(
			array_filter(
				$projects,
				static function ( $p ) use ( $names ) {
					return in_array( $p['city']['en'], $names, true );
				}
			)
		);
		$point    = self::map_point( $country['geo'] );
		$n        = count( $listings );
		return array(
			'slug'          => $country['slug'],
			'url'           => self::page_url( $lang, 'countries/' . $country['slug'] ),
			'name'          => $country['name'][ $lang ],
			'tagline'       => $country['tagline'][ $lang ] ?? '',
			'summaryHtml'   => Html::rich_text( $country['summary'][ $lang ] ),
			'image'         => $media->url( $country['image'] ),
			'cities'        => array_map(
				static function ( $city ) use ( $lang ) {
					return array(
						'name' => $city['name'][ $lang ],
						'url'  => self::page_url( $lang, 'properties' ) . '?q=' . Html::encode_uri_component( $city['name'][ $lang ] ),
					);
				},
				$cities
			),
			'citiesLabel'   => implode(
				' · ',
				array_map(
					static function ( $city ) use ( $lang ) {
						return $city['name'][ $lang ];
					},
					$cities
				)
			),
			'hasCities'     => count( $cities ) > 0,
			'listings'      => array_map(
				static function ( $p ) use ( $locale, $media ) {
					return self::property( $p, $locale, $media );
				},
				$listings
			),
			'hasListings'   => $n > 0,
			'listingsLabel' => 1 === $n ? $locale->t( 'listings.one' ) : $locale->t( 'listings.count', array( 'count' => $locale->number( $n ) ) ),
			'projects'      => array_map(
				static function ( $p ) use ( $locale, $media ) {
					return self::project( $p, $locale, $media );
				},
				$own
			),
			'hasProjects'   => count( $own ) > 0,
			'mapX'          => $point['x'],
			'mapY'          => $point['y'],
		);
	}

	/**
	 * A destination page view (the renderer's destinationVM): like a country, plus a category and pictures.
	 *
	 * @param array  $destination Destination.
	 * @param Locale $locale      Locale.
	 * @param Media  $media       Media.
	 * @param array  $properties  The site's listings.
	 * @param array  $projects    The site's projects.
	 * @return array
	 */
	public static function destination( array $destination, Locale $locale, Media $media, array $properties, array $projects ): array {
		$lang    = $locale->lang;
		$place   = self::country( $destination, $locale, $media, $properties, $projects );
		$gallery = array_values( (array) ( $destination['gallery'] ?? array() ) );
		$shots   = array();
		foreach ( $gallery as $index => $ref ) {
			$shots[] = array(
				'src'   => $media->url( $ref ),
				'index' => $index,
			);
		}
		return array(
			'slug'        => $destination['slug'],
			'url'         => self::page_url( $lang, 'destinations/' . $destination['slug'] ),
			'name'        => $place['name'],
			'category'    => $destination['category'][ $lang ],
			'tagline'     => $place['tagline'],
			'summaryHtml' => $place['summaryHtml'],
			'image'       => $place['image'],
			'gallery'     => $shots,
			'hasGallery'  => count( $gallery ) > 0,
			'citiesLabel' => $place['citiesLabel'],
			'hasCities'   => $place['hasCities'],
			'listings'    => $place['listings'],
			'hasListings' => $place['hasListings'],
			'projects'    => $place['projects'],
			'hasProjects' => $place['hasProjects'],
			'mapX'        => $place['mapX'],
			'mapY'        => $place['mapY'],
		);
	}

	/**
	 * An insight (article) view (the renderer's insightVM). Reading time counts words as JavaScript's \s splits them.
	 *
	 * @param array  $insight Insight.
	 * @param Locale $locale  Locale.
	 * @param Media  $media   Media.
	 * @return array
	 */
	public static function insight( array $insight, Locale $locale, Media $media ): array {
		$lang    = $locale->lang;
		$body    = (string) $insight['body'][ $lang ];
		$words   = count( array_filter( (array) preg_split( '/[\s\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+/u', $body ), 'strlen' ) );
		$minutes = max( 1, (int) round( $words / 200 ) );
		return array(
			'slug'         => $insight['slug'],
			'url'          => self::page_url( $lang, 'insights/' . $insight['slug'] ),
			'title'        => $insight['title'][ $lang ],
			'category'     => $insight['category'][ $lang ],
			'date'         => $insight['date'],
			'dateLabel'    => $locale->date( (string) $insight['date'] ),
			'excerpt'      => $insight['excerpt'][ $lang ],
			'bodyHtml'     => Html::rich_text( $body ),
			'image'        => $media->url( $insight['image'] ),
			'author'       => $insight['author'][ $lang ] ?? '',
			'readingLabel' => $locale->plural( 'insight.minutes', $minutes ),
		);
	}
}
