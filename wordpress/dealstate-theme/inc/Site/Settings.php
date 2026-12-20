<?php
/**
 * The site's settings in the Customizer, and the site config the renderer reads.
 *
 * @package DealState
 */

namespace DealState\Site;

use DealState\Content\Store;
use DealState\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Design, languages, brand, colours, fonts, contact details and SEO, edited in Appearance → Customize and kept as
 * theme mods. A field never saved shows the chosen design's demo value, so a new site looks like its demo until
 * the owner changes it. config() turns them into a SiteConfig (@dsb/schema) over the design's demo config, whose
 * pages and sections stay as they are until W4 makes them editable.
 */
final class Settings {
	const MOD        = 'dealstate_brand';
	const DESIGN     = 'dealstate_design';
	const LANGUAGE   = 'dealstate_language';
	const LANGUAGES  = 'dealstate_languages';
	const DIGITS     = 'dealstate_digits';
	const SOCIAL     = array( 'instagram', 'x', 'linkedin', 'facebook', 'tiktok', 'snapchat', 'youtube' );
	const PHONE      = '/^\+[1-9]\d{7,14}$/';
	const EMAIL      = '/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/';
	const HTTPS      = '/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d{2,5})?(?:[\/?#]\S*)?$/i';
	const HEX        = '/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/';
	const TEN_DIGITS = '/^\d{10}$/';

	/**
	 * The brand fields: key → [Customizer section, kind, path in the config, longest text, required].
	 * Kinds: text, textarea, phone, email, url, image, license.
	 *
	 * @return array<string, array{0: string, 1: string, 2: string, 3: int, 4: bool}>
	 */
	public static function fields(): array {
		$fields = array();
		foreach ( array( 'en', 'ar' ) as $lang ) {
			$fields[ "name_$lang" ]    = array( 'brand', 'text', "brand.name.$lang", 80, false );
			$fields[ "tagline_$lang" ] = array( 'brand', 'text', "brand.tagline.$lang", 160, false );
		}
		$fields['logo']      = array( 'brand', 'image', 'brand.logo.light', 0, true );
		$fields['logo_dark'] = array( 'brand', 'image', 'brand.logo.dark', 0, false );
		$fields['favicon']   = array( 'brand', 'image', 'brand.favicon', 0, false );
		$fields['fal']       = array( 'brand', 'license', 'brand.licenses.fal', 10, false );
		$fields['cr']        = array( 'brand', 'license', 'brand.licenses.cr', 10, false );
		$fields['phone']     = array( 'contact', 'phone', 'brand.contact.phone', 16, true );
		$fields['whatsapp']  = array( 'contact', 'phone', 'brand.contact.whatsapp', 16, false );
		$fields['email']     = array( 'contact', 'email', 'brand.contact.email', 200, true );
		foreach ( array( 'en', 'ar' ) as $lang ) {
			$fields[ "address_$lang" ] = array( 'contact', 'text', "brand.contact.address.$lang", 200, false );
			$fields[ "hours_$lang" ]   = array( 'contact', 'text', "brand.contact.hours.$lang", 120, false );
		}
		$fields['map_url'] = array( 'contact', 'url', 'brand.contact.mapUrl', 500, false );
		foreach ( self::SOCIAL as $network ) {
			$fields[ "social_$network" ] = array( 'contact', 'url', "brand.contact.social.$network", 500, false );
		}
		$fields['profile_photo'] = array( 'profile', 'image', 'brand.profile.photo', 0, false );
		foreach ( array( 'en', 'ar' ) as $lang ) {
			$fields[ "profile_title_$lang" ] = array( 'profile', 'text', "brand.profile.title.$lang", 80, false );
			$fields[ "profile_bio_$lang" ]   = array( 'profile', 'textarea', "brand.profile.bio.$lang", 3000, false );
		}
		foreach ( array( 'en', 'ar' ) as $lang ) {
			$fields[ "seo_title_$lang" ]       = array( 'seo', 'text', "seo.title.$lang", 70, false );
			$fields[ "seo_description_$lang" ] = array( 'seo', 'textarea', "seo.description.$lang", 170, false );
		}
		$fields['og_image'] = array( 'seo', 'image', 'seo.ogImage', 0, false );
		return $fields;
	}

	/** Hooks. */
	public static function boot(): void {
		add_action( 'customize_register', array( self::class, 'customize' ) );
	}

	/**
	 * The chosen design's demo site (config and content), as shipped in dist/.
	 *
	 * @param string|null $design Design id; the chosen one by default.
	 * @return array{config: array, content: array}
	 */
	public static function demo( ?string $design = null ): array {
		static $cache = array();
		$design = $design ?? Theme::design();
		if ( ! isset( $cache[ $design ] ) ) {
			$file               = DEALSTATE_DIST . '/designs/' . $design . '/demo/site.json';
			$cache[ $design ]   = json_decode( (string) file_get_contents( $file ), true, 512, JSON_THROW_ON_ERROR );
		}
		return $cache[ $design ];
	}

	/**
	 * The design's manifest.
	 *
	 * @param string|null $design Design id.
	 * @return array
	 */
	public static function manifest( ?string $design = null ): array {
		static $cache = array();
		$design = $design ?? Theme::design();
		if ( ! isset( $cache[ $design ] ) ) {
			$cache[ $design ] = json_decode( (string) file_get_contents( DEALSTATE_DIST . '/designs/' . $design . '/manifest.json' ), true, 512, JSON_THROW_ON_ERROR );
		}
		return $cache[ $design ];
	}

	/**
	 * The font registry (families and their files).
	 *
	 * @return array
	 */
	public static function fonts(): array {
		static $registry = null;
		if ( null === $registry ) {
			$file     = DEALSTATE_DIST . '/fonts.json';
			$registry = is_readable( $file ) ? (array) json_decode( (string) file_get_contents( $file ), true ) : array( 'families' => array() );
		}
		return $registry;
	}

	/**
	 * A value at a dotted path.
	 *
	 * @param array  $data Data.
	 * @param string $path "a.b.c".
	 * @return mixed
	 */
	public static function get( array $data, string $path ) {
		foreach ( explode( '.', $path ) as $part ) {
			if ( ! is_array( $data ) || ! array_key_exists( $part, $data ) ) {
				return null;
			}
			$data = $data[ $part ];
		}
		return $data;
	}

	/**
	 * Sets a value at a dotted path.
	 *
	 * @param array  $data  Data.
	 * @param string $path  "a.b.c".
	 * @param mixed  $value Value.
	 */
	private static function set( array &$data, string $path, $value ): void {
		$parts = explode( '.', $path );
		$last  = array_pop( $parts );
		$node  = &$data;
		foreach ( $parts as $part ) {
			if ( ! isset( $node[ $part ] ) || ! is_array( $node[ $part ] ) ) {
				$node[ $part ] = array();
			}
			$node = &$node[ $part ];
		}
		$node[ $last ] = $value;
	}

	/**
	 * Removes the value at a dotted path.
	 *
	 * @param array  $data Data.
	 * @param string $path "a.b.c".
	 */
	private static function remove( array &$data, string $path ): void {
		$parts = explode( '.', $path );
		$last  = array_pop( $parts );
		$node  = &$data;
		foreach ( $parts as $part ) {
			if ( ! isset( $node[ $part ] ) || ! is_array( $node[ $part ] ) ) {
				return;
			}
			$node = &$node[ $part ];
		}
		unset( $node[ $last ] );
	}

	/**
	 * A brand field's value: as saved, else the design's demo value. Images are media references.
	 *
	 * @param string $key Field key.
	 * @return string
	 */
	public static function value( string $key ): string {
		$field = self::fields()[ $key ];
		$saved = (array) get_theme_mod( self::MOD, array() );
		if ( 'image' === $field[1] ) {
			$id = (int) ( $saved[ $key ] ?? 0 );
			if ( $id > 0 && 'attachment' === get_post_type( $id ) ) {
				return 'wp:' . $id;
			}
			return (string) self::get( self::demo()['config'], $field[2] );
		}
		if ( array_key_exists( $key, $saved ) ) {
			return (string) $saved[ $key ];
		}
		return (string) self::get( self::demo()['config'], $field[2] );
	}

	/**
	 * The design's colour tokens with the site's own colours on top.
	 *
	 * @param string|null $design Design id.
	 * @return array<string, string> Token → colour the site sets (only those differing from the design).
	 */
	public static function colors( ?string $design = null ): array {
		$design = $design ?? Theme::design();
		$saved  = (array) get_theme_mod( self::MOD, array() );
		$out    = array();
		foreach ( self::manifest( $design )['tokens']['colors'] as $name => $default ) {
			$value = (string) ( $saved[ "color__{$design}__{$name}" ] ?? '' );
			if ( preg_match( self::HEX, $value ) && strtolower( $value ) !== strtolower( $default ) ) {
				$out[ $name ] = $value;
			}
		}
		return $out;
	}

	/**
	 * The site's fonts where they differ from the design's, or null.
	 *
	 * @param string|null $design Design id.
	 * @return array|null {en?: {heading, body}, ar?: {heading, body}}
	 */
	public static function chosen_fonts( ?string $design = null ): ?array {
		$design   = $design ?? Theme::design();
		$saved    = (array) get_theme_mod( self::MOD, array() );
		$tokens   = self::manifest( $design )['tokens']['fonts'];
		$families = self::fonts()['families'] ?? array();
		$out      = array();
		foreach ( array( 'en', 'ar' ) as $lang ) {
			$pair    = $tokens[ $lang ];
			$changed = false;
			foreach ( array( 'heading', 'body' ) as $role ) {
				$value = (string) ( $saved[ "font__{$design}__{$lang}__{$role}" ] ?? '' );
				if ( '' !== $value && isset( $families[ $value ] ) && $value !== $pair[ $role ] ) {
					$pair[ $role ] = $value;
					$changed       = true;
				}
			}
			if ( $changed ) {
				$out[ $lang ] = $pair;
			}
		}
		return $out ? $out : null;
	}

	/**
	 * The site's main language.
	 *
	 * @return string "ar" or "en".
	 */
	public static function main_lang(): string {
		return Store::main_lang();
	}

	/**
	 * The languages the site shows, main first.
	 *
	 * @return string[]
	 */
	public static function languages(): array {
		$main = self::main_lang();
		return 'main' === get_theme_mod( self::LANGUAGES, 'both' ) ? array( $main ) : array( $main, 'ar' === $main ? 'en' : 'ar' );
	}

	/**
	 * The site's address without a trailing slash (scheme, host and any folder WordPress is installed in).
	 *
	 * @return string
	 */
	public static function domain(): string {
		return untrailingslashit( home_url() );
	}

	/**
	 * The folder WordPress is installed in ("" at the root of the domain, else "/folder").
	 *
	 * @return string
	 */
	public static function base_path(): string {
		return untrailingslashit( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ) );
	}

	/**
	 * The site config: the design's demo config with the site's settings on top.
	 *
	 * @return array
	 */
	public static function config(): array {
		$design = Theme::design();
		$config = self::demo( $design )['config'];

		$config['site']['id']        = 'wordpress';
		$config['site']['languages'] = array(
			'default' => self::main_lang(),
			'enabled' => self::languages(),
			'digits'  => 'arab' === get_theme_mod( self::DIGITS, $config['site']['languages']['digits'] ?? 'latn' ) ? 'arab' : 'latn',
		);
		$config['site']['domain']    = self::domain();

		$has_profile = isset( $config['brand']['profile'] );
		foreach ( self::fields() as $key => $field ) {
			if ( 'profile' === $field[0] && ! $has_profile ) {
				continue;
			}
			$value = trim( self::value( $key ) );
			if ( '' === $value && ! preg_match( '/\.(en|ar)$/', $field[2] ) ) {
				self::remove( $config, $field[2] );
			} else {
				self::set( $config, $field[2], $value );
			}
		}
		// A text in both languages is left out when both are empty (where the schema allows it).
		foreach ( array( 'brand.tagline', 'brand.contact.address', 'brand.contact.hours' ) as $path ) {
			$text = self::get( $config, $path );
			if ( is_array( $text ) && '' === trim( $text['en'] ?? '' ) && '' === trim( $text['ar'] ?? '' ) ) {
				self::remove( $config, $path );
			}
		}
		$config['brand']['contact']['social'] = (array) ( $config['brand']['contact']['social'] ?? array() );
		$config['brand']['licenses']          = (array) ( $config['brand']['licenses'] ?? array() );
		$config['brand']['colors']            = self::colors( $design );
		$config['brand']['fonts']             = self::chosen_fonts( $design );
		// The pages' sections: the site pages edited in WordPress (Pages), else the demo's.
		foreach ( Pages::published( $design ) as $key => $sections ) {
			if ( isset( $config['pages'][ $key ] ) ) {
				$config['pages'][ $key ]['sections'] = $sections;
			}
		}
		return $config;
	}

	/**
	 * Font files to preload for each language: the heading font, as the renderer chooses (assets.ts).
	 *
	 * @return array{en: string[], ar: string[]}
	 */
	public static function preload(): array {
		$tokens   = self::manifest()['tokens']['fonts'];
		$chosen   = self::chosen_fonts() ?? array();
		$families = self::fonts()['families'] ?? array();
		$out      = array(
			'en' => array(),
			'ar' => array(),
		);
		foreach ( array(
			'en' => 'latin',
			'ar' => 'arabic',
		) as $lang => $subset ) {
			$name    = $chosen[ $lang ]['heading'] ?? $tokens[ $lang ]['heading'];
			$family  = $families[ $name ] ?? null;
			$pattern = $family['files'][ $subset ] ?? null;
			if ( $pattern ) {
				$weights        = $family['weights'] ?? array( $family['weight'] ?? '400' );
				$file           = str_replace( '{weight}', (string) $weights[0], $pattern );
				$out[ $lang ][] = get_theme_file_uri( 'dist/fonts/' . $file );
			}
		}
		return $out;
	}

	/**
	 * Media reference → URL: library attachments ("wp:<id>"), files of a design's demo ("media/…", the chosen
	 * design's first), or https links as they are.
	 *
	 * @param string $ref Reference.
	 * @return string
	 */
	public static function media_url( string $ref ): string {
		if ( preg_match( '/^wp:(\d+)$/', $ref, $m ) ) {
			return (string) wp_get_attachment_url( (int) $m[1] );
		}
		if ( 0 === strpos( $ref, 'media/' ) && false === strpos( $ref, '..' ) ) {
			foreach ( array_unique( array_merge( array( Theme::design() ), Theme::designs() ) ) as $design ) {
				if ( is_file( DEALSTATE_DIST . '/designs/' . $design . '/demo/' . $ref ) ) {
					return get_theme_file_uri( 'dist/designs/' . $design . '/demo/' . $ref );
				}
			}
			return '';
		}
		if ( 'theme:assets/profile.svg' === $ref ) {
			return get_theme_file_uri( 'assets/profile.svg' );
		}
		return preg_match( '#^https://#i', $ref ) ? $ref : '';
	}

	/**
	 * Customizer panel.
	 *
	 * @param \WP_Customize_Manager $wp_customize Customizer.
	 */
	public static function customize( $wp_customize ): void {
		$wp_customize->add_panel(
			'dealstate',
			array(
				'title'    => __( 'DealState site', 'dealstate' ),
				'priority' => 20,
			)
		);
		$sections = array(
			'design'  => __( 'Design and languages', 'dealstate' ),
			'brand'   => __( 'Brand', 'dealstate' ),
			'colors'  => __( 'Colours and fonts', 'dealstate' ),
			'contact' => __( 'Contact details', 'dealstate' ),
			'profile' => __( 'Agent profile', 'dealstate' ),
			'seo'     => __( 'Search engines', 'dealstate' ),
		);
		foreach ( $sections as $id => $title ) {
			$args = array(
				'title' => $title,
				'panel' => 'dealstate',
			);
			if ( 'profile' === $id ) {
				$args['active_callback'] = static function () {
					return isset( self::demo()['config']['brand']['profile'] );
				};
			}
			$wp_customize->add_section( "dealstate_$id", $args );
		}

		// Design and languages.
		$designs = array();
		foreach ( (array) json_decode( (string) file_get_contents( DEALSTATE_DIST . '/designs.json' ), true ) as $design ) {
			$designs[ $design['id'] ] = $design['name']['en'] . ' · ' . $design['name']['ar'] . ' (' . ( 'agent' === $design['category'] ? __( 'agent', 'dealstate' ) : __( 'developer', 'dealstate' ) ) . ')';
		}
		$selects = array(
			self::DESIGN    => array( __( 'Design', 'dealstate' ), $designs, Theme::DEFAULT_DESIGN ),
			self::LANGUAGE  => array(
				__( 'Main language', 'dealstate' ),
				array(
					'ar' => 'العربية',
					'en' => 'English',
				),
				'ar',
			),
			self::LANGUAGES => array(
				__( 'Languages shown', 'dealstate' ),
				array(
					'both' => __( 'Arabic and English', 'dealstate' ),
					'main' => __( 'The main language only', 'dealstate' ),
				),
				'both',
			),
			self::DIGITS    => array(
				__( 'Digits on Arabic pages', 'dealstate' ),
				array(
					'latn' => '0123456789',
					'arab' => '٠١٢٣٤٥٦٧٨٩',
				),
				'latn',
			),
		);
		foreach ( $selects as $id => $select ) {
			$wp_customize->add_setting(
				$id,
				array(
					'default'           => $select[2],
					'sanitize_callback' => static function ( $value ) use ( $select ) {
						return array_key_exists( (string) $value, $select[1] ) ? (string) $value : $select[2];
					},
				)
			);
			$wp_customize->add_control(
				$id,
				array(
					'label'   => $select[0],
					'section' => 'dealstate_design',
					'type'    => 'select',
					'choices' => $select[1],
				)
			);
		}

		// Brand, contact, profile and SEO fields.
		$labels = self::labels();
		foreach ( self::fields() as $key => $field ) {
			$setting = self::MOD . "[$key]";
			$wp_customize->add_setting(
				$setting,
				array(
					'default'           => 'image' === $field[1] ? '' : self::value( $key ),
					'sanitize_callback' => static function ( $value ) use ( $field ) {
						return self::sanitize( $value, $field );
					},
					'validate_callback' => static function ( $validity, $value ) use ( $field ) {
						$message = self::problem( $value, $field );
						if ( $message ) {
							$validity->add( 'invalid', $message );
						}
						return $validity;
					},
				)
			);
			$label = $labels[ $key ] ?? $key;
			if ( 'image' === $field[1] ) {
				$wp_customize->add_control(
					new \WP_Customize_Media_Control(
						$wp_customize,
						$setting,
						array(
							'label'       => $label,
							'description' => __( 'Empty: the design\'s own image.', 'dealstate' ),
							'section'     => 'dealstate_' . $field[0],
							'mime_type'   => 'image',
						)
					)
				);
				continue;
			}
			$attrs = array( 'maxlength' => $field[3] );
			if ( preg_match( '/_ar$/', $key ) ) {
				$attrs += array(
					'dir'  => 'rtl',
					'lang' => 'ar',
				);
			}
			$wp_customize->add_control(
				$setting,
				array(
					'label'       => $label,
					'section'     => 'dealstate_' . $field[0],
					'type'        => 'textarea' === $field[1] ? 'textarea' : ( 'email' === $field[1] ? 'email' : ( 'url' === $field[1] ? 'url' : 'text' ) ),
					'input_attrs' => $attrs,
				)
			);
		}

		// Colours and fonts of the chosen design (each design keeps its own).
		$design   = Theme::design();
		$manifest = self::manifest( $design );
		foreach ( $manifest['tokens']['colors'] as $name => $default ) {
			$setting = self::MOD . "[color__{$design}__{$name}]";
			$wp_customize->add_setting(
				$setting,
				array(
					'default'           => $default,
					'sanitize_callback' => 'sanitize_hex_color',
				)
			);
			$wp_customize->add_control(
				new \WP_Customize_Color_Control(
					$wp_customize,
					$setting,
					array(
						/* translators: %s: colour name, e.g. "primary". */
						'label'   => sprintf( __( 'Colour: %s', 'dealstate' ), $name ),
						'section' => 'dealstate_colors',
					)
				)
			);
		}
		$families = self::fonts()['families'] ?? array();
		foreach ( array( 'en', 'ar' ) as $lang ) {
			$choices = array();
			foreach ( $families as $name => $family ) {
				if ( 'en' === $lang || isset( $family['files']['arabic'] ) ) {
					$choices[ $name ] = $name;
				}
			}
			foreach ( array( 'heading', 'body' ) as $role ) {
				$setting = self::MOD . "[font__{$design}__{$lang}__{$role}]";
				$default = $manifest['tokens']['fonts'][ $lang ][ $role ];
				$wp_customize->add_setting(
					$setting,
					array(
						'default'           => $default,
						'sanitize_callback' => static function ( $value ) use ( $choices, $default ) {
							return isset( $choices[ (string) $value ] ) ? (string) $value : $default;
						},
					)
				);
				$wp_customize->add_control(
					$setting,
					array(
						'label'   => self::font_label( $lang, $role ),
						'section' => 'dealstate_colors',
						'type'    => 'select',
						'choices' => $choices,
					)
				);
			}
		}
	}

	/**
	 * A font control's label.
	 *
	 * @param string $lang "en" or "ar".
	 * @param string $role "heading" or "body".
	 * @return string
	 */
	private static function font_label( string $lang, string $role ): string {
		$labels = array(
			'en-heading' => __( 'English headings font', 'dealstate' ),
			'en-body'    => __( 'English text font', 'dealstate' ),
			'ar-heading' => __( 'Arabic headings font', 'dealstate' ),
			'ar-body'    => __( 'Arabic text font', 'dealstate' ),
		);
		return $labels[ "$lang-$role" ];
	}

	/**
	 * Field labels.
	 *
	 * @return array<string, string>
	 */
	private static function labels(): array {
		$labels = array(
			'name_en'               => __( 'Name (English)', 'dealstate' ),
			'name_ar'               => 'الاسم (عربي)',
			'tagline_en'            => __( 'Tagline (English)', 'dealstate' ),
			'tagline_ar'            => 'الشعار النصي (عربي)',
			'logo'                  => __( 'Logo', 'dealstate' ),
			'logo_dark'             => __( 'Logo on light backgrounds', 'dealstate' ),
			'favicon'               => __( 'Browser icon', 'dealstate' ),
			'fal'                   => __( 'FAL licence number (10 digits)', 'dealstate' ),
			'cr'                    => __( 'Commercial registration (10 digits)', 'dealstate' ),
			'phone'                 => __( 'Phone (+9665…)', 'dealstate' ),
			'whatsapp'              => __( 'WhatsApp (+9665…)', 'dealstate' ),
			'email'                 => __( 'Email', 'dealstate' ),
			'address_en'            => __( 'Address (English)', 'dealstate' ),
			'address_ar'            => 'العنوان (عربي)',
			'hours_en'              => __( 'Opening hours (English)', 'dealstate' ),
			'hours_ar'              => 'ساعات العمل (عربي)',
			'map_url'               => __( 'Map link (https)', 'dealstate' ),
			'profile_photo'         => __( 'Photo', 'dealstate' ),
			'profile_title_en'      => __( 'Title (English)', 'dealstate' ),
			'profile_title_ar'      => 'المسمى (عربي)',
			'profile_bio_en'        => __( 'Biography (English)', 'dealstate' ),
			'profile_bio_ar'        => 'نبذة (عربي)',
			'seo_title_en'          => __( 'Home page title (English)', 'dealstate' ),
			'seo_title_ar'          => 'عنوان الصفحة الرئيسية (عربي)',
			'seo_description_en'    => __( 'Description (English)', 'dealstate' ),
			'seo_description_ar'    => 'الوصف (عربي)',
			'og_image'              => __( 'Sharing image', 'dealstate' ),
		);
		foreach ( self::SOCIAL as $network ) {
			/* translators: %s: social network, e.g. "instagram". */
			$labels[ "social_$network" ] = sprintf( __( '%s link (https)', 'dealstate' ), ucfirst( $network ) );
		}
		return $labels;
	}

	/**
	 * A field's value as stored.
	 *
	 * @param mixed $value Value.
	 * @param array $field Field.
	 * @return mixed
	 */
	public static function sanitize( $value, array $field ) {
		if ( 'image' === $field[1] ) {
			return absint( $value );
		}
		$value = 'textarea' === $field[1] ? sanitize_textarea_field( (string) $value ) : sanitize_text_field( (string) $value );
		if ( 'phone' === $field[1] ) {
			$value = (string) preg_replace( '/[\s()-]/', '', $value );
		}
		return trim( $value );
	}

	/**
	 * Why a value cannot be saved, or "".
	 *
	 * @param mixed $value Value.
	 * @param array $field Field.
	 * @return string
	 */
	public static function problem( $value, array $field ): string {
		if ( 'image' === $field[1] ) {
			return '';
		}
		$value = (string) self::sanitize( $value, $field );
		if ( '' === $value ) {
			return $field[4] ? __( 'This is needed.', 'dealstate' ) : '';
		}
		if ( mb_strlen( $value ) > $field[3] ) {
			/* translators: %d: number of characters. */
			return sprintf( __( 'Keep it to %d characters.', 'dealstate' ), $field[3] );
		}
		$checks = array(
			'phone'   => array( self::PHONE, __( 'Use the international form, e.g. +966500000000.', 'dealstate' ) ),
			'email'   => array( self::EMAIL, __( 'Use an email address.', 'dealstate' ) ),
			'url'     => array( self::HTTPS, __( 'Use an https:// link.', 'dealstate' ) ),
			'license' => array( self::TEN_DIGITS, __( 'Use the 10 digits.', 'dealstate' ) ),
		);
		if ( isset( $checks[ $field[1] ] ) && ! preg_match( $checks[ $field[1] ][0], $value ) ) {
			return $checks[ $field[1] ][1];
		}
		return '';
	}
}
