<?php
/**
 * A whole site's pages, matching packages/renderer/src/render.ts.
 *
 * @package DealState
 */

namespace DealState\Render;

use DealState\Templates;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Renders a site (SiteConfig and SiteContent as decoded JSON, the shapes of @dsb/schema) with a design's
 * templates, giving the same HTML as the Node renderer. The theme builds config and content from WordPress
 * (W2–W3) and uses page_view() for the parts between its header and footer.
 */
final class Site {
	const NAV_ORDER = array( 'home', 'projects', 'listings', 'about', 'contact' );

	const PAGE_PATH = array(
		'home'     => '',
		'projects' => 'projects',
		'listings' => 'properties',
		'about'    => 'about',
		'contact'  => 'contact',
		'project'  => 'projects',
		'property' => 'properties',
		'agent'    => 'agents',
		'sell'           => 'sell',
		'neighbourhoods' => 'neighbourhoods',
		'agents'         => 'agents',
		'journal'        => 'journal',
		'off-market'     => 'off-market',
		'services'       => 'services',
		'countries'      => 'countries',
		'country'        => 'countries',
		'knowledge'      => 'knowledge-base',
		'reviews'        => 'reviews',
		'account'        => 'account',
		'corporate'      => 'corporate',
		'upcoming'       => 'upcoming-projects',
		'careers'        => 'careers',
		'media'          => 'media',
		'enquire'        => 'enquire',
		'destination'    => 'destinations',
		'insight'        => 'insights',
	);

	/** Pages of one item and the page that lists them (the renderer's ITEM_PARENT). */
	const ITEM_PARENT = array(
		'project'  => 'projects',
		'property' => 'listings',
		'agent'    => 'agents',
		'country'  => 'countries',
		'destination' => 'projects',
		'insight'     => 'media',
	);

	const RADIUS = array(
		'none' => '0px',
		'sm'   => '4px',
		'md'   => '8px',
		'lg'   => '14px',
		'xl'   => '24px',
	);

	/** @var array */
	private $config;

	/** @var array */
	private $content;

	/** @var array The design's manifest. */
	private $manifest;

	/** @var array<string, array<string, string>> UI strings by language. */
	private $strings;

	/** @var array<string, array<string, string>> The runtime's strings by language. */
	private $runtime_strings;

	/** @var Templates */
	private $templates;

	/**
	 * Options: year, assets {css, js}, preload {en: [], ar: []}, media (callable), endpoint, people (callable:
	 * "property"|"project", slug, Locale → {agent, developer} views or null; the WordPress sites' profiles).
	 *
	 * @var array
	 */
	private $options;

	/** @var Media */
	private $media;

	/** @var array<string, string> The address's listing filters (Search::query()). */
	private $query = array();

	/**
	 * @param array     $config          Site config.
	 * @param array     $content         Site content.
	 * @param array     $manifest        The design's manifest (dist/designs/<id>/manifest.json).
	 * @param array     $strings         The design's UI strings by language (strings.json).
	 * @param array     $runtime_strings The runtime's strings by language (dist/runtime-strings.json).
	 * @param Templates $templates       The design's templates.
	 * @param array     $options         See $options.
	 */
	public function __construct( array $config, array $content, array $manifest, array $strings, array $runtime_strings, Templates $templates, array $options = array() ) {
		$this->config          = $config;
		$this->content         = $content;
		$this->manifest        = $manifest;
		$this->strings         = $strings;
		$this->runtime_strings = $runtime_strings;
		$this->templates       = $templates;
		$this->options         = $options;
		$this->media           = new Media( $options['media'] ?? null );
	}

	/**
	 * Listing filters from the address, applied to filterable listings grids (Search).
	 *
	 * @param array $query Search::query().
	 */
	public function set_query( array $query ): void {
		$this->query = $query;
	}

	/**
	 * The languages the site is published in.
	 *
	 * @return string[]
	 */
	public function languages(): array {
		return $this->config['site']['languages']['enabled'];
	}

	/**
	 * Every page of the site: fixed pages, plus one per project, property and agent.
	 *
	 * @return array[] key, path, project, property and agent (content) or null.
	 */
	public function pages(): array {
		$pages = array();
		foreach ( array_keys( $this->config['pages'] ) as $key ) {
			if ( 'project' === $key ) {
				foreach ( $this->content['projects'] as $project ) {
					$pages[] = array( 'key' => $key, 'path' => 'projects/' . $project['slug'], 'project' => $project, 'property' => null, 'agent' => null ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				}
			} elseif ( 'property' === $key ) {
				foreach ( $this->content['properties'] as $property ) {
					$pages[] = array( 'key' => $key, 'path' => 'properties/' . $property['slug'], 'project' => null, 'property' => $property, 'agent' => null ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				}
			} elseif ( 'agent' === $key ) {
				foreach ( $this->content['agents'] ?? array() as $agent ) {
					$pages[] = array( 'key' => $key, 'path' => 'agents/' . $agent['slug'], 'project' => null, 'property' => null, 'agent' => $agent ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				}
			} elseif ( 'country' === $key ) {
				foreach ( $this->content['countries'] ?? array() as $country ) {
					$pages[] = array( 'key' => $key, 'path' => 'countries/' . $country['slug'], 'project' => null, 'property' => null, 'agent' => null, 'country' => $country ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				}
			} elseif ( 'destination' === $key ) {
				foreach ( $this->content['destinations'] ?? array() as $destination ) {
					$pages[] = array( 'key' => $key, 'path' => 'destinations/' . $destination['slug'], 'project' => null, 'property' => null, 'agent' => null, 'destination' => $destination ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				}
			} elseif ( 'insight' === $key ) {
				foreach ( $this->content['insights'] ?? array() as $insight ) {
					$pages[] = array( 'key' => $key, 'path' => 'insights/' . $insight['slug'], 'project' => null, 'property' => null, 'agent' => null, 'insight' => $insight ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				}
			} else {
				$pages[] = array( 'key' => $key, 'path' => self::PAGE_PATH[ $key ] ?? $key, 'project' => null, 'property' => null, 'agent' => null ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
			}
		}
		return $pages;
	}

	/**
	 * The page for a path ("", "projects", "projects/x", …), or null.
	 *
	 * @param string $path Path inside a language.
	 * @return array|null
	 */
	public function page( string $path ): ?array {
		foreach ( $this->pages() as $page ) {
			if ( trim( $path, '/' ) === $page['path'] ) {
				return $page;
			}
		}
		return null;
	}

	/**
	 * The not-found page (the home page's header and footer, nothing current in the menu).
	 *
	 * @return array
	 */
	public static function not_found(): array {
		return array(
			'key'      => 'home',
			'path'     => '',
			'project'  => null,
			'property' => null,
			'agent'    => null,
		);
	}

	/**
	 * A whole HTML page, as the static site has it.
	 *
	 * @param string $lang      Language.
	 * @param array  $page      From pages() or not_found().
	 * @param bool   $not_found The 404 page.
	 * @return string
	 */
	public function render_page( string $lang, array $page, bool $not_found = false ): string {
		$parts                       = $this->page_view( $lang, $page, $not_found );
		$parts['layout']['sectionsHtml'] = implode( "\n", $parts['sections'] );
		return $this->templates->partial( 'layout', self::view( $parts['layout'] ) );
	}

	/**
	 * The page's layout view (without sectionsHtml) and its sections' HTML.
	 *
	 * @param string $lang      Language.
	 * @param array  $page      From pages() or not_found().
	 * @param bool   $not_found The 404 page.
	 * @return array{layout: array, sections: string[]}
	 */
	public function page_view( string $lang, array $page, bool $not_found = false ): array {
		$config    = $this->config;
		$languages = $this->languages();
		$digits    = 'ar' === $lang ? $config['site']['languages']['digits'] : 'latn';
		$locale    = new Locale( $lang, $digits, $this->strings[ $lang ] ?? array() );
		$media     = $this->media;
		$project   = $page['project'] ? $this->with_people( 'project', ContentViews::project( $page['project'], $locale, $media ), $locale ) : null;
		$property  = $page['property'] ? $this->with_people( 'property', ContentViews::property( $page['property'], $locale, $media ), $locale ) : null;
		$agent     = ! empty( $page['agent'] ) ? ContentViews::agent( $page['agent'], $locale, $media, $this->content['properties'] ) : null;
		$countries = $this->countries( $locale );
		$country   = $this->country_of( $page, $countries );
		$site      = $this->site_view( $locale, $not_found ? 'not-found' : $page['key'], $this->country_links( $countries, $not_found ? null : $country ) );
		$url       = ContentViews::page_url( $lang, $page['path'] );
		$page_conf = $page['conf'] ?? $config['pages'][ $page['key'] ];
		$t         = $locale->strings;
		$facets    = $this->facets( $locale );

		$context  = array(
			'locale'   => $locale,
			'site'     => $this->section_site( $site, $page, $property ?? $project ),
			'project'  => $project,
			'property' => $property,
			'agent'     => $agent,
			'country'   => $country,
			'countries' => $countries,
			'facets'    => $facets,
		) + $this->entries( $locale, $page );
		$sections = array();
		if ( $not_found ) {
			$sections[] = $this->not_found_html( $locale, $site['homeUrl'] );
		} else {
			foreach ( $page_conf['sections'] as $section ) {
				if ( empty( $section['enabled'] ) ) {
					continue;
				}
				$sections[] = $this->section_in( $context, $page, $section );
			}
		}

		$destination = $context['destination'];
		$insight     = $context['insight'];
		$name        = $project['name'] ?? $property['title'] ?? $agent['name'] ?? $country['name'] ?? $destination['name'] ?? $insight['title'] ?? '';
		$seo  = $page_conf['seo'] ?? array();
		if ( $not_found ) {
			$title = $locale->t( 'notFound.title' ) . ' | ' . $site['name'];
		} elseif ( 'home' === $page['key'] ) {
			$title = $config['seo']['title'][ $lang ];
		} else {
			$own   = ( $seo['title'][ $lang ] ?? '' ) ?: $name;
			$title = ( '' !== $own ? $own : $locale->t( 'nav.' . $page['key'] ) ) . ' | ' . $site['name'];
		}
		$summary     = $page['property']
			? implode( ' · ', array( $property['typeLabel'], $property['purposeLabel'], $property['location'], $property['price'] ) )
			: '';
		$agent_sum   = $agent ? implode( ' · ', array_filter( array( $agent['role'], $agent['region'], $site['name'] ) ) ) : '';
		$land_sum    = $country ? ( '' !== $country['tagline'] ? $country['tagline'] : $country['citiesLabel'] ) : '';
		$place_sum   = $destination ? ( '' !== $destination['tagline'] ? $destination['tagline'] : $destination['category'] ) : '';
		$story_sum   = $insight ? $insight['excerpt'] : '';
		$description = ( $seo['description'][ $lang ] ?? '' ) ?: ( ( $project['summary'] ?? '' ) ?: ( $summary ?: ( $agent_sum ?: ( $land_sum ?: ( $place_sum ?: ( $story_sum ?: $config['seo']['description'][ $lang ] ) ) ) ) ) );
		$og_ref      = $seo['ogImage'] ?? ( $page['project'] ? ( $page['project']['cover'] ?? null ) : ( $page['property']['gallery'][0] ?? ( ! empty( $page['agent'] ) ? $page['agent']['photo'] : ( ! empty( $page['country'] ) ? $page['country']['image'] : ( ! empty( $page['destination'] ) ? $page['destination']['image'] : ( ! empty( $page['insight'] ) ? $page['insight']['image'] : ( $config['seo']['ogImage'] ?? null ) ) ) ) ) ) );
		$og_image    = $media->url( $og_ref );
		$other       = null;
		foreach ( $languages as $l ) {
			if ( $l !== $lang ) {
				$other = $l;
				break;
			}
		}
		$tokens = $this->manifest['tokens'];
		$motion = $tokens['motion'] ?? '';
		$layout = array(
			'page'               => array(
				'key'          => $page['key'],
				'lang'         => $lang,
				'dir'          => 'ar' === $lang ? 'rtl' : 'ltr',
				'digits'       => $digits,
				'motionClass'  => 'none' === $motion ? 'motion-none' : ( 'reduced' === $motion ? 'motion-reduced' : '' ),
				'title'        => $title,
				'description'  => $description,
				'canonical'    => ! empty( $config['site']['domain'] ) && ! $not_found ? $this->absolute( $url ) : '',
				'noindex'      => $not_found,
				'alternates'   => array_map(
					function ( $l ) use ( $page ) {
						return array(
							'lang' => $l,
							'href' => $this->absolute( ContentViews::page_url( $l, $page['path'] ) ),
						);
					},
					$languages
				),
				'xDefault'     => $this->absolute( '/' ),
				'ogLocale'     => 'ar' === $lang ? 'ar_SA' : 'en_US',
				'ogImage'      => '' !== $og_image ? $this->absolute( $og_image ) : '',
				'themeColor'   => $tokens['colors']['surface'],
				'tokensCss'    => $this->tokens_css(),
				'preload'      => array_map(
					static function ( $href ) {
						return array(
							'href'        => $href,
							'as'          => 'font',
							'type'        => 'font/woff2',
							'crossorigin' => true,
						);
					},
					$this->options['preload'][ $lang ] ?? array()
				),
				'switch'       => $other
					? array(
						'lang'  => $other,
						'href'  => ContentViews::page_url( $other, $not_found ? '' : $page['path'] ),
						'label' => $locale->t( 'otherLangLabel' ),
						'title' => $locale->t( 'switchTo' ),
					)
					: null,
				'jsonLd'       => $not_found ? '' : ( 'home' === $page['key'] ? Html::inline_json( $this->organization( $site, $lang ) ) : ( $agent ? Html::inline_json( $this->agent_ld( $site, $agent, $og_image ) ) : ( isset( $page['jsonLd'] ) ? Html::inline_json( $page['jsonLd'] ) : '' ) ) ),
			),
			'site'               => $site,
			't'                  => $t,
			'assets'             => $this->options['assets'] ?? array(
				'css' => '',
				'js'  => '',
			),
			'runtimeStringsJson' => Html::inline_json( $this->runtime_strings( $lang ) ),
		);
		return array(
			'layout'   => $layout,
			'sections' => $sections,
		);
	}

	/**
	 * One section's HTML on a page, as page_view() gives it (the Elementor widgets' preview).
	 *
	 * @param string $lang    Language.
	 * @param array  $page    From pages().
	 * @param array  $section Section instance: uid, type, data.
	 * @return string
	 */
	public function section_html( string $lang, array $page, array $section ): string {
		$digits   = 'ar' === $lang ? $this->config['site']['languages']['digits'] : 'latn';
		$locale   = new Locale( $lang, $digits, $this->strings[ $lang ] ?? array() );
		$project  = $page['project'] ? $this->with_people( 'project', ContentViews::project( $page['project'], $locale, $this->media ), $locale ) : null;
		$property = $page['property'] ? $this->with_people( 'property', ContentViews::property( $page['property'], $locale, $this->media ), $locale ) : null;
		$agent    = ! empty( $page['agent'] ) ? ContentViews::agent( $page['agent'], $locale, $this->media, $this->content['properties'] ) : null;
		$lands    = $this->countries( $locale );
		$country  = $this->country_of( $page, $lands );
		return $this->section_in(
			array(
				'locale'    => $locale,
				'site'      => $this->section_site( $this->site_view( $locale, $page['key'], $this->country_links( $lands, $country ) ), $page, $property ?? $project ),
				'project'   => $project,
				'property'  => $property,
				'agent'     => $agent,
				'country'   => $country,
				'countries' => $lands,
				'facets'    => $this->facets( $locale ),
			) + $this->entries( $locale, $page ),
			$page,
			$section
		);
	}

	/**
	 * A section's HTML in a page context (locale, site, project, property, agent and facets views).
	 *
	 * @param array $context Context.
	 * @param array $page    The page.
	 * @param array $section Section instance.
	 * @return string
	 */
	private function section_in( array $context, array $page, array $section ): string {
		$def = null;
		foreach ( $this->manifest['sections'] as $candidate ) {
			if ( $candidate['type'] === $section['type'] ) {
				$def = $candidate;
				break;
			}
		}
		if ( ! $def ) {
			return '';
		}
		$locale = $context['locale'];
		$lang   = $locale->lang;
		$data   = SectionView::build(
			$def,
			(array) ( $section['data'] ?? array() ),
			array(
				'locale'   => $locale,
				'media'    => $this->media,
				'config'   => $this->config,
				'content'  => $this->content,
				'uid'      => $section['uid'],
				'project'  => $context['project'],
				'property' => $context['property'] ? $context['property']['slug'] : null,
				'agent'    => ! empty( $context['agent'] ) ? $context['agent']['slug'] : null,
				'endpoint' => $this->options['endpoint'] ?? FormView::LEAD_ENDPOINT,
			)
		);
		$view   = array(
			'uid'      => $section['uid'],
			'data'     => $data ? $data : new \stdClass(),
			'site'     => $context['site'],
			'project'  => $context['project'],
			'property' => $context['property'],
			'agent'    => $context['agent'] ?? null,
			'country'  => $context['country'] ?? null,
			'countries' => $context['countries'] ?? array(),
			'hasCountries' => ! empty( $context['countries'] ),
			'destination'     => $context['destination'] ?? null,
			'destinations'    => $context['destinations'] ?? array(),
			'hasDestinations' => ! empty( $context['destinations'] ),
			'insight'         => $context['insight'] ?? null,
			'insights'        => $context['insights'] ?? array(),
			'hasInsights'     => ! empty( $context['insights'] ),
			'otherInsights'   => $context['otherInsights'] ?? array(),
			'facets'   => $context['facets'],
			't'        => $locale->strings,
			'lang'     => $lang,
			'page'     => array(
				'key'  => $page['key'],
				'lang' => $lang,
				'dir'  => 'ar' === $lang ? 'rtl' : 'ltr',
			),
		);
		if ( $this->query && 'listings-grid' === $section['type'] && ! empty( $data['filters'] ) && ! empty( $data['source'] ) ) {
			$texts          = Search::card_texts( $this->templates->section( $section['type'], self::view( $view ) ) );
			$applied        = Search::apply( $data, $context['facets'], $this->query, $texts, $locale );
			$view['data']   = $applied['data'];
			$view['facets'] = $applied['facets'];
		}
		return $this->templates->section( $section['type'], self::view( $view ) );
	}

	/**
	 * A listing's or project's agent and developer (WordPress sites), from the "people" option.
	 *
	 * @param string $kind   "property" or "project".
	 * @param array  $view   Its view.
	 * @param Locale $locale Locale.
	 * @return array
	 */
	private function with_people( string $kind, array $view, Locale $locale ): array {
		$people = isset( $this->options['people'] ) ? call_user_func( $this->options['people'], $kind, $view['slug'], $locale ) : null;
		foreach ( array( 'agent', 'developer' ) as $role ) {
			if ( ! empty( $people[ $role ] ) ) {
				$view[ $role ] = $people[ $role ];
			}
		}
		return $view;
	}

	/**
	 * The site view the page's sections see: on a profile page, the person's contact details and licence
	 * (agent-bio shows the site's); on a listing or project with an agent, the agent's phone and WhatsApp.
	 * The header and footer keep the site's.
	 *
	 * @param array      $site Site view.
	 * @param array      $page The page.
	 * @param array|null $item The page's property or project view.
	 * @return array
	 */
	private function section_site( array $site, array $page, ?array $item ): array {
		$person = $page['person'] ?? ( $item['agent'] ?? null );
		if ( ! $person || ( empty( $person['contact'] ) && ! isset( $page['person'] ) ) ) {
			return $site;
		}
		$site['contact'] = array_merge( $site['contact'], $person['contact'] );
		if ( isset( $page['person'] ) ) {
			// Never the site owner's licence or portrait on someone else's profile.
			$site['licenses'] = $person['licenses'];
			$site['profile']  = $person['profile'];
		}
		return $site;
	}

	/**
	 * A view model → a mustache.php view (through JSON, so lists, objects and values behave as in mustache.js).
	 *
	 * @param array $view View model.
	 * @return mixed
	 */
	public static function view( array $view ) {
		return Templates::view_from_json( Html::json( $view ) );
	}

	/**
	 * :root custom properties from the design's tokens with the brand's colours and fonts on top.
	 *
	 * @return string
	 */
	public function tokens_css(): string {
		$tokens = $this->manifest['tokens'];
		$brand  = $this->config['brand'];
		$colors = array_merge( $tokens['colors'], $brand['colors'] ?? array() );
		$fonts  = array(
			'en' => array_merge( $tokens['fonts']['en'], $brand['fonts']['en'] ?? array() ),
			'ar' => array_merge( $tokens['fonts']['ar'], $brand['fonts']['ar'] ?? array() ),
		);
		$family = static function ( $name, $fallback ) {
			return "'" . preg_replace( '/[^A-Za-z0-9 -]/', '', (string) $name ) . "', " . $fallback;
		};
		$vars   = array();
		foreach ( $colors as $name => $value ) {
			$vars[] = "--c-{$name}:{$value}";
		}
		return ':root{' . implode( ';', $vars ) . ';--radius:' . self::RADIUS[ $tokens['radius'] ]
			. ';--font-heading:' . $family( $fonts['en']['heading'], 'Georgia, serif' )
			. ';--font-body:' . $family( $fonts['en']['body'], 'system-ui, sans-serif' ) . '}'
			. ':root:lang(ar){--font-heading:' . $family( $fonts['ar']['heading'], 'Tahoma, sans-serif' )
			. ';--font-body:' . $family( $fonts['ar']['body'], 'Tahoma, sans-serif' ) . '}';
	}

	/**
	 * "+966500000000" → "+966 50 000 0000"; other numbers keep their form.
	 *
	 * @param string $phone Phone number.
	 * @return string
	 */
	public static function display_phone( string $phone ): string {
		if ( preg_match( '/^\+966(5\d)(\d{3})(\d{4})$/', $phone, $m ) || preg_match( '/^\+966(1\d)(\d{3})(\d{4})$/', $phone, $m ) ) {
			return "+966 {$m[1]} {$m[2]} {$m[3]}";
		}
		return preg_match( '/^\+?(800|920)(\d{3})(\d{3,4})$/', $phone, $m ) ? "{$m[1]} {$m[2]} {$m[3]}" : $phone;
	}

	/**
	 * The language's runtime strings, with the design's overrides of the same keys.
	 *
	 * @param string $lang Language.
	 * @return array
	 */
	private function runtime_strings( string $lang ): array {
		$base = $this->runtime_strings[ $lang ] ?? array();
		return array_merge( $base, array_intersect_key( $this->strings[ $lang ] ?? array(), $base ) );
	}

	/**
	 * Absolute URL when the site has a domain.
	 *
	 * @param string $path Path.
	 * @return string
	 */
	private function absolute( string $path ): string {
		// Media in WordPress are already absolute (the static sites' are root-relative).
		if ( preg_match( '#^https?://#i', $path ) ) {
			return $path;
		}
		return ! empty( $this->config['site']['domain'] ) ? $this->config['site']['domain'] . $path : $path;
	}

	/**
	 * Every page the site has, by key: its address and whether it is the one shown (for a design's own menu).
	 *
	 * @param string $lang    Language.
	 * @param string $current Current page key.
	 * @return array<string, array{url: string, current: bool}>
	 */
	private function page_links( string $lang, string $current ): array {
		$links = array();
		foreach ( array_keys( (array) $this->config['pages'] ) as $key ) {
			if ( isset( self::ITEM_PARENT[ $key ] ) ) {
				continue;
			}
			$links[ $key ] = array(
				'url'     => ContentViews::page_url( $lang, self::PAGE_PATH[ $key ] ?? $key ),
				'current' => self::is_current( $key, $current ),
			);
		}
		return $links;
	}

	/**
	 * Is the menu item $key the page shown, or the list the shown item belongs to?
	 *
	 * @param string $key     Menu item's page key.
	 * @param string $current Current page key.
	 * @return bool
	 */
	private static function is_current( string $key, string $current ): bool {
		return $key === $current || ( self::ITEM_PARENT[ $current ] ?? null ) === $key;
	}

	/**
	 * Destinations and insights (newest first) in one language, and the ones the page is about (the renderer's
	 * `destination(s)`, `insight(s)` and `otherInsights`).
	 *
	 * @param Locale $locale Locale.
	 * @param array  $page   The page.
	 * @return array
	 */
	private function entries( Locale $locale, array $page ): array {
		$destinations = array();
		foreach ( (array) ( $this->content['destinations'] ?? array() ) as $destination ) {
			$view          = ContentViews::destination( $destination, $locale, $this->media, $this->content['properties'], $this->content['projects'] );
			$view['first'] = array() === $destinations;
			$destinations[] = $view;
		}
		$stories = array();
		foreach ( array_values( (array) ( $this->content['insights'] ?? array() ) ) as $i => $story ) {
			$stories[] = array( $i, $story );
		}
		// Newest first; one day keeps the saved order, as the renderer's stable sort does (usort is not stable on PHP 7.4).
		usort(
			$stories,
			static function ( $a, $b ) {
				$by_date = strcmp( (string) $b[1]['date'], (string) $a[1]['date'] );
				return 0 !== $by_date ? $by_date : $a[0] - $b[0];
			}
		);
		$insights = array();
		foreach ( $stories as $entry ) {
			$insights[] = ContentViews::insight( $entry[1], $locale, $this->media );
		}
		$destination = null;
		foreach ( $destinations as $view ) {
			if ( ! empty( $page['destination'] ) && $view['slug'] === $page['destination']['slug'] ) {
				$destination = $view;
			}
		}
		$insight = null;
		foreach ( $insights as $view ) {
			if ( ! empty( $page['insight'] ) && $view['slug'] === $page['insight']['slug'] ) {
				$insight = $view;
			}
		}
		return array(
			'destination'   => $destination,
			'destinations'  => $destinations,
			'insight'       => $insight,
			'insights'      => $insights,
			'otherInsights' => $insight
				? array_values(
					array_filter(
						$insights,
						static function ( $view ) use ( $insight ) {
							return $view['slug'] !== $insight['slug'];
						}
					)
				)
				: $insights,
		);
	}

	/**
	 * Every country's view in one language (the renderer's `countries`).
	 *
	 * @param Locale $locale Locale.
	 * @return array[]
	 */
	private function countries( Locale $locale ): array {
		$out = array();
		foreach ( (array) ( $this->content['countries'] ?? array() ) as $country ) {
			$view          = ContentViews::country( $country, $locale, $this->media, $this->content['properties'], $this->content['projects'] );
			$view['first'] = array() === $out;
			$out[]         = $view;
		}
		return $out;
	}

	/**
	 * The country a page is about (its view), if any.
	 *
	 * @param array   $page      The page.
	 * @param array[] $countries From countries().
	 * @return array|null
	 */
	private function country_of( array $page, array $countries ): ?array {
		if ( empty( $page['country'] ) ) {
			return null;
		}
		foreach ( $countries as $view ) {
			if ( $view['slug'] === $page['country']['slug'] ) {
				return $view;
			}
		}
		return null;
	}

	/**
	 * Countries for menus and footers: name, address and whether it is the page shown.
	 *
	 * @param array[]    $countries From countries().
	 * @param array|null $current   The page's country view.
	 * @return array[]
	 */
	private function country_links( array $countries, ?array $current ): array {
		return array_map(
			static function ( $c ) use ( $current ) {
				return array(
					'name'    => $c['name'],
					'url'     => $c['url'],
					'current' => null !== $current && $c['slug'] === $current['slug'],
				);
			},
			$countries
		);
	}

	/**
	 * Brand, menu and contact details every template may use.
	 *
	 * @param Locale $locale  Locale.
	 * @param string $current Current page key ("not-found" for none).
	 * @return array
	 */
	private function site_view( Locale $locale, string $current, array $countries = array() ): array {
		$lang   = $locale->lang;
		$config = $this->config;
		$brand  = $config['brand'];
		$media  = $this->media;
		$nav    = array();
		foreach ( self::NAV_ORDER as $key ) {
			$sections = $config['pages'][ $key ]['sections'] ?? null;
			if ( ! $sections || ! array_filter( array_column( $sections, 'enabled' ) ) ) {
				continue;
			}
			$nav[] = array(
				'key'     => $key,
				'label'   => $locale->t( 'nav.' . $key ),
				'url'     => ContentViews::page_url( $lang, self::PAGE_PATH[ $key ] ),
				'current' => self::is_current( $key, $current ),
			);
		}
		$contact = $brand['contact'];
		$social  = array();
		foreach ( (array) ( $contact['social'] ?? array() ) as $network => $url ) {
			$social[] = array(
				'network' => $network,
				'url'     => $url,
				'label'   => $network,
			);
		}
		$whatsapp = $contact['whatsapp'] ?? '';
		$licenses = $brand['licenses'] ?? array();
		$profile  = $brand['profile'] ?? null;
		$year     = (int) ( $this->options['year'] ?? gmdate( 'Y' ) );
		return array(
			'name'        => $brand['name'][ $lang ],
			'tagline'     => $brand['tagline'][ $lang ] ?? '',
			'logo'        => array(
				'light' => $media->url( $brand['logo']['light'] ),
				'dark'  => $media->url( $brand['logo']['dark'] ?? $brand['logo']['light'] ),
			),
			'favicon'     => $media->url( $brand['favicon'] ?? null ),
			'homeUrl'     => ContentViews::page_url( $lang ),
			'listingsUrl' => isset( $config['pages']['listings'] ) ? ContentViews::page_url( $lang, 'properties' ) : '',
			'nav'         => $nav,
			'links'       => $this->page_links( $lang, $current ),
			'countries'   => $countries,
			'hasCountries' => count( $countries ) > 0,
			'headerCta'   => isset( $config['pages']['contact'] )
				? array(
					'label' => $locale->t( 'cta.header' ),
					'href'  => ContentViews::page_url( $lang, 'contact' ),
				)
				: null,
			'contact'     => array(
				'phone'           => $contact['phone'],
				'phoneHref'       => 'tel:' . $contact['phone'],
				'phoneDisplay'    => self::display_phone( $contact['phone'] ),
				'whatsappDisplay' => $whatsapp ? self::display_phone( $whatsapp ) : '',
				'whatsappHref'    => $whatsapp ? 'https://wa.me/' . preg_replace( '/[^\d]/', '', $whatsapp ) : '',
				'email'           => $contact['email'],
				'address'         => $contact['address'][ $lang ] ?? '',
				'hours'           => $contact['hours'][ $lang ] ?? '',
				'mapUrl'          => $contact['mapUrl'] ?? '',
			),
			'social'      => $social,
			'hasSocial'   => count( $social ) > 0,
			'licenses'    => ! empty( $licenses['fal'] ) || ! empty( $licenses['cr'] ) ? $licenses : null,
			'profile'     => $profile
				? array(
					'photo' => $media->url( $profile['photo'] ?? null ),
					'title' => $profile['title'][ $lang ],
					'bio'   => $profile['bio'][ $lang ],
				)
				: null,
			'year'        => str_replace( array( ',', '٬' ), '', $locale->number( $year ) ),
		);
	}

	/**
	 * Choices for listing search forms, from the listings the site has.
	 *
	 * @param Locale $locale Locale.
	 * @return array
	 */
	private function facets( Locale $locale ): array {
		$lang       = $locale->lang;
		$properties = $this->content['properties'];
		$types      = array_values( array_unique( array_column( $properties, 'type' ) ) );
		$purposes   = array_values( array_unique( array_column( $properties, 'purpose' ) ) );
		$cities     = array();
		foreach ( $properties as $p ) {
			$cities[ '#' . $p['city']['en'] ] = array(
				'value' => $p['city']['en'],
				'label' => $p['city'][ $lang ],
			);
		}
		$top = 0;
		foreach ( $properties as $p ) {
			if ( 'sale' === $p['purpose'] ) {
				$top = max( $top, $p['price_sar'] );
			}
		}
		$steps = array_values(
			array_filter(
				array( 500000, 1000000, 2000000, 3000000, 5000000, 10000000, 20000000 ),
				static function ( $step ) use ( $top ) {
					return $step < $top;
				}
			)
		);
		$largest  = 0;
		$features = array();
		foreach ( $properties as $p ) {
			$largest = max( $largest, $p['area_sqm'] );
			foreach ( (array) $p['features'] as $key ) {
				$features[ '#' . $key ] = $key;
			}
		}
		$areas = array_values(
			array_filter(
				array( 50, 100, 150, 200, 300, 500, 1000 ),
				static function ( $step ) use ( $largest ) {
					return $step < $largest;
				}
			)
		);
		$count = count( $properties );
		return array(
			'has'         => $count > 0,
			'types'       => array_map(
				static function ( $value ) use ( $locale ) {
					return array(
						'value' => $value,
						'label' => $locale->t( 'type.' . $value ),
					);
				},
				$types
			),
			'cities'      => array_values( $cities ),
			'purposes'    => array_map(
				static function ( $value ) use ( $locale ) {
					return array(
						'value' => $value,
						'label' => $locale->t( 'purpose.' . $value ),
					);
				},
				$purposes
			),
			'hasPurposes' => count( $purposes ) > 1,
			'beds'        => array_map(
				static function ( $value ) use ( $locale ) {
					return array(
						'value' => $value,
						'label' => $locale->t( 'beds.min', array( 'count' => $locale->number( $value ) ) ),
					);
				},
				array( 1, 2, 3, 4, 5 )
			),
			'baths'       => array_map(
				static function ( $value ) use ( $locale ) {
					return array(
						'value' => $value,
						'label' => $locale->t( 'beds.min', array( 'count' => $locale->number( $value ) ) ),
					);
				},
				array( 1, 2, 3, 4, 5 )
			),
			'prices'      => array_map(
				static function ( $value ) use ( $locale ) {
					return array(
						'value' => $value,
						'label' => $locale->t( 'price.max', array( 'price' => $locale->price( $value ) ) ),
					);
				},
				$steps
			),
			'areas'       => array_map(
				static function ( $value ) use ( $locale ) {
					return array(
						'value' => $value,
						'label' => $locale->t( 'area.min', array( 'area' => $locale->number( $value ) ) ),
					);
				},
				$areas
			),
			'features'    => array_map(
				static function ( $key ) use ( $locale ) {
					return array(
						'value' => $key,
						'label' => $locale->strings[ 'feature.' . $key ] ?? ContentViews::humanize( $key ),
					);
				},
				array_values( $features )
			),
			'count'       => $count,
			'countLabel'  => 1 === $count ? $locale->t( 'listings.one' ) : $locale->t( 'listings.count', array( 'count' => $locale->number( $count ) ) ),
		);
	}

	/**
	 * Schema.org organisation for the home page.
	 *
	 * @param array  $site Site view.
	 * @param string $lang Language.
	 * @return array
	 */
	private function organization( array $site, string $lang ): array {
		$contact = $this->config['brand']['contact'];
		$data    = array(
			'@context'  => 'https://schema.org',
			'@type'     => 'agent' === $this->config['site']['category'] ? 'RealEstateAgent' : 'Organization',
			'name'      => $site['name'],
			'url'       => $this->absolute( ContentViews::page_url( $lang ) ),
			'logo'      => $this->absolute( $site['logo']['light'] ),
			'telephone' => $contact['phone'],
			'email'     => $contact['email'],
		);
		if ( '' !== $site['contact']['address'] ) {
			$data['address'] = $site['contact']['address'];
		}
		$data['sameAs'] = array_column( $site['social'], 'url' );
		return $data;
	}

	/**
	 * Schema.org agent for an agent's profile page (the renderer's agentLd).
	 *
	 * @param array  $site  Site view.
	 * @param array  $agent Agent view.
	 * @param string $image Its image URL.
	 * @return array
	 */
	private function agent_ld( array $site, array $agent, string $image ): array {
		$data = array(
			'@context' => 'https://schema.org',
			'@type'    => 'RealEstateAgent',
			'name'     => $agent['name'],
			'jobTitle' => $agent['role'],
			'worksFor' => array(
				'@type' => 'Organization',
				'name'  => $site['name'],
				'url'   => $this->absolute( $site['homeUrl'] ),
			),
			'url'      => $this->absolute( $agent['url'] ),
		);
		if ( '' !== $image ) {
			$data['image'] = $this->absolute( $image );
		}
		if ( '' !== $agent['phone'] ) {
			$data['telephone'] = $agent['phone'];
		}
		if ( '' !== $agent['email'] ) {
			$data['email'] = $agent['email'];
		}
		if ( '' !== $agent['region'] ) {
			$data['areaServed'] = $agent['region'];
		}
		return $data;
	}

	/**
	 * The 404 page's content.
	 *
	 * @param Locale $locale   Locale.
	 * @param string $home_url Home page URL.
	 * @return string
	 */
	private function not_found_html( Locale $locale, string $home_url ): string {
		$e = array( Html::class, 'escape' );
		return '<section class="section not-found"><div class="container not-found__inner"><p class="eyebrow">404</p><h1 class="not-found__title">'
			. $e( $locale->t( 'notFound.title' ) ) . '</h1><p class="not-found__text">' . $e( $locale->t( 'notFound.text' ) )
			. '</p><a class="btn" href="' . $e( $home_url ) . '">' . $e( $locale->t( 'notFound.home' ) ) . '</a></div></section>';
	}
}
