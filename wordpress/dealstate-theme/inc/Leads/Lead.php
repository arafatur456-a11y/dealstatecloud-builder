<?php
/**
 * Lead intake rules, the same as a static site's ERP bridge (packages/bridge-php/php/lib/lead.php): the form
 * definitions the pages show (spec()), the checks a submission must pass (validate()) and the readable summary
 * the ERP keeps (notes()). Plain PHP, so tests/lead-parity.php can hold it to the bridge's own answers.
 *
 * @package DealState
 */

namespace DealState\Leads;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * Form spec, validation and notes for website leads.
 */
final class Lead {
	/** Hidden or link-filled values a form may carry besides its own fields. */
	const CONTEXT_FIELDS = array( 'project', 'unit', 'unit_type', 'brochure', 'property', 'agent' );
	const UTM_FIELDS     = array( 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content' );

	const LABELS = array(
		'ar' => array(
			'form'      => 'النموذج',
			'page'      => 'الصفحة',
			'language'  => 'لغة الزائر',
			'project'   => 'المشروع',
			'unit'      => 'الوحدة',
			'unit_type' => 'نوع الوحدة',
			'brochure'  => 'الكتيّب',
			'property'  => 'العقار',
			'agent'     => 'المستشار',
			'campaign'  => 'الحملة',
			'phone'     => 'الجوال',
			'yes'       => 'نعم',
			'no'        => 'لا',
			'en'        => 'الإنجليزية',
			'ar'        => 'العربية',
		),
		'en' => array(
			'form'      => 'Form',
			'page'      => 'Page',
			'language'  => 'Visitor language',
			'project'   => 'Project',
			'unit'      => 'Unit',
			'unit_type' => 'Unit type',
			'brochure'  => 'Brochure',
			'property'  => 'Property',
			'agent'     => 'Agent',
			'campaign'  => 'Campaign',
			'phone'     => 'Phone',
			'yes'       => 'Yes',
			'no'        => 'No',
			'en'        => 'English',
			'ar'        => 'Arabic',
		),
	);

	/**
	 * The site's forms as the checks need them (the bridge's forms.json, packages/bridge-php bridgeFormsSpec).
	 *
	 * @param array $config  Site config (forms, site.languages.default).
	 * @param array $content Site content (projects, properties).
	 * @return array{forms: array, notes_lang: string, catalog: array}
	 */
	public static function spec( array $config, array $content ): array {
		$projects   = (array) ( $content['projects'] ?? array() );
		$properties = (array) ( $content['properties'] ?? array() );
		$from       = static function ( ?string $source ) use ( $projects, $properties ): ?array {
			switch ( $source ) {
				case 'projects':
					return array_values( array_column( $projects, 'slug' ) );
				case 'units.types':
					$ids = array();
					foreach ( $projects as $project ) {
						foreach ( (array) ( $project['unitTypes'] ?? array() ) as $type ) {
							$ids[] = (string) $type['id'];
						}
					}
					return array_values( array_unique( $ids ) );
				case 'properties.types':
					return array_values( array_unique( array_column( $properties, 'type' ) ) );
				case 'properties.cities':
					return array_values(
						array_unique(
							array_map(
								static function ( $p ) {
									return (string) ( $p['city']['en'] ?? '' );
								},
								$properties
							)
						)
					);
				default:
					return null;
			}
		};
		$forms = array();
		foreach ( (array) ( $config['forms'] ?? array() ) as $key => $form ) {
			$fields = array();
			foreach ( (array) ( $form['fields'] ?? array() ) as $field ) {
				$options  = null;
				if ( 'select' === $field['kind'] ) {
					$options = ! empty( $field['options'] ) ? array_column( $field['options'], 'value' ) : $from( $field['optionsFrom'] ?? null );
				}
				$fields[] = array(
					'name'     => (string) $field['name'],
					'kind'     => (string) $field['kind'],
					'required' => ! empty( $field['required'] ),
					'label'    => $field['label'],
					'options'  => $options,
				);
			}
			$erp                   = (array) ( $form['erp'] ?? array() );
			$forms[ (string) $key ] = array(
				'purpose' => (string) ( $form['purpose'] ?? $key ),
				'title'   => $form['title'] ?? array(),
				'fields'  => $fields,
				'consent' => ! empty( $form['consent'] ),
				'erp'     => array(
					'category' => (string) ( $erp['category'] ?? 'buyer' ),
					'stage'    => isset( $erp['opportunity_stage'] ) && '' !== $erp['opportunity_stage'] ? (string) $erp['opportunity_stage'] : null,
					'tag'      => isset( $erp['tag'] ) && '' !== $erp['tag'] ? (string) $erp['tag'] : null,
				),
			);
		}
		$unit_types = array();
		foreach ( $projects as $project ) {
			foreach ( (array) ( $project['unitTypes'] ?? array() ) as $type ) {
				$unit_types[ (string) $type['id'] ] = $unit_types[ (string) $type['id'] ] ?? $type['label'];
			}
		}
		$names = array();
		foreach ( $projects as $project ) {
			$names[ (string) $project['slug'] ] = $project['name'];
		}
		$agents = array();
		foreach ( (array) ( $content['agents'] ?? array() ) as $agent ) {
			$agents[ (string) $agent['slug'] ] = $agent['name'];
		}
		return array(
			'notes_lang' => 'en' === ( $config['site']['languages']['default'] ?? 'ar' ) ? 'en' : 'ar',
			'forms'      => $forms,
			'catalog'    => array(
				'projects'  => $names,
				'unitTypes' => $unit_types,
				'agents'    => $agents,
			),
		);
	}

	/**
	 * Length in characters.
	 *
	 * @param string $value Text.
	 * @return int
	 */
	private static function len( string $value ): int {
		return mb_strlen( $value, 'UTF-8' );
	}

	/**
	 * The first $max characters.
	 *
	 * @param string $value Text.
	 * @param int    $max   Characters.
	 * @return string
	 */
	public static function cut( string $value, int $max ): string {
		return mb_substr( $value, 0, $max, 'UTF-8' );
	}

	/**
	 * Plain text: valid UTF-8, no control characters (line breaks kept only when $multiline); null otherwise.
	 *
	 * @param mixed $value     Value.
	 * @param bool  $multiline Keep line breaks.
	 * @return string|null
	 */
	public static function clean( $value, bool $multiline = false ): ?string {
		if ( is_bool( $value ) || is_array( $value ) || is_object( $value ) || null === $value ) {
			return null;
		}
		$text = (string) $value;
		if ( ! preg_match( '//u', $text ) ) {
			return null;
		}
		$text = str_replace( "\r\n", "\n", $text );
		$text = (string) preg_replace( $multiline ? '/[\x00-\x09\x0B-\x1F\x7F]/u' : '/[\x00-\x1F\x7F]/u', $multiline ? '' : ' ', $text );
		return trim( $text );
	}

	/**
	 * Saudi and international numbers → E.164 (+9665XXXXXXXX); null when it is not a phone number.
	 *
	 * @param string $value Number as typed (Arabic-Indic digits allowed).
	 * @return string|null
	 */
	public static function phone( string $value ): ?string {
		$value = strtr(
			$value,
			array(
				'٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9', // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				'۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9', // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
			)
		);
		$value = (string) preg_replace( '/[\s().\-]/', '', $value );
		if ( 0 === strpos( $value, '00' ) ) {
			$value = '+' . substr( $value, 2 );
		}
		if ( preg_match( '/^05\d{8}$/', $value ) ) {
			$value = '+966' . substr( $value, 1 );
		} elseif ( preg_match( '/^5\d{8}$/', $value ) ) {
			$value = '+966' . $value;
		} elseif ( preg_match( '/^9665\d{8}$/', $value ) ) {
			$value = '+' . $value;
		}
		if ( ! preg_match( '/^\+[1-9]\d{7,14}$/', $value ) ) {
			return null;
		}
		if ( 0 === strpos( $value, '+966' ) && ! preg_match( '/^\+966(5\d{8}|1\d{8}|[2-8]\d{7,8}|9200\d{5}|800\d{7})$/', $value ) ) {
			return null;
		}
		return $value;
	}

	/**
	 * Whether a checkbox value is ticked.
	 *
	 * @param mixed $value Value.
	 * @return bool
	 */
	private static function checked( $value ): bool {
		return true === $value || 'true' === $value || '1' === $value || 'on' === $value;
	}

	/**
	 * Checks a submission. Returns ['errors' => [field => code]] or ['lead' => [...]].
	 * Error codes match the runtime's messages: required, phone, email, invalid, consent.
	 *
	 * @param array  $input The posted JSON: form, lang, page, fields, utm.
	 * @param array  $spec  spec().
	 * @param string $url   The site's address (the page path is added to it).
	 * @param int    $now   Unix time.
	 * @return array
	 */
	public static function validate( array $input, array $spec, string $url, int $now ): array {
		$key  = is_string( $input['form'] ?? null ) ? $input['form'] : '';
		$form = $spec['forms'][ $key ] ?? null;
		if ( ! is_array( $form ) ) {
			return array( 'errors' => array( 'form' => 'invalid' ) );
		}
		$raw     = is_array( $input['fields'] ?? null ) ? $input['fields'] : array();
		$errors  = array();
		$answers = array();
		$contact = array(
			'name'  => '',
			'phone' => '',
			'email' => '',
		);

		foreach ( $form['fields'] as $field ) {
			$name     = (string) $field['name'];
			$kind     = (string) $field['kind'];
			$required = ! empty( $field['required'] );
			$value    = $raw[ $name ] ?? null;

			if ( 'checkbox' === $kind ) {
				$checked = self::checked( $value );
				if ( $required && ! $checked ) {
					$errors[ $name ] = 'required';
				}
				$answers[] = array(
					'name'  => $name,
					'kind'  => $kind,
					'label' => $field['label'],
					'value' => $checked,
				);
				continue;
			}

			$text = null === $value ? '' : self::clean( $value, 'textarea' === $kind );
			if ( null === $text ) {
				$errors[ $name ] = 'invalid';
				continue;
			}
			if ( '' === $text ) {
				if ( $required ) {
					$errors[ $name ] = 'required';
				}
				continue;
			}
			switch ( $kind ) {
				case 'email':
					$text = strtolower( $text );
					if ( strlen( $text ) > 254 || ! filter_var( $text, FILTER_VALIDATE_EMAIL ) ) {
						$errors[ $name ] = 'email';
						continue 2;
					}
					if ( '' === $contact['email'] ) {
						$contact['email'] = $text;
					}
					break;
				case 'phone':
					$phone = self::phone( $text );
					if ( null === $phone ) {
						$errors[ $name ] = 'phone';
						continue 2;
					}
					$text = $phone;
					if ( '' === $contact['phone'] ) {
						$contact['phone'] = $phone;
					}
					break;
				case 'select':
					$options = $field['options'] ?? null;
					if ( ( is_array( $options ) && ! in_array( $text, $options, true ) ) || self::len( $text ) > 120 ) {
						$errors[ $name ] = 'invalid';
						continue 2;
					}
					break;
				case 'date':
					$date = \DateTime::createFromFormat( '!Y-m-d', $text );
					if ( ! $date || $date->format( 'Y-m-d' ) !== $text ) {
						$errors[ $name ] = 'invalid';
						continue 2;
					}
					break;
				case 'textarea':
					if ( self::len( $text ) > 3000 ) {
						$errors[ $name ] = 'invalid';
						continue 2;
					}
					break;
				default:
					if ( self::len( $text ) > ( 'name' === $name ? 120 : 200 ) ) {
						$errors[ $name ] = 'invalid';
						continue 2;
					}
			}
			if ( 'name' === $name ) {
				$contact['name'] = $text;
			}
			$answers[] = array(
				'name'  => $name,
				'kind'  => $kind,
				'label' => $field['label'],
				'value' => $text,
			);
		}

		if ( ! empty( $form['consent'] ) && ! self::checked( $raw['consent'] ?? null ) ) {
			$errors['consent'] = 'consent';
		}
		if ( $errors ) {
			return array( 'errors' => $errors );
		}

		$context = array();
		foreach ( self::CONTEXT_FIELDS as $name ) {
			$text = isset( $raw[ $name ] ) ? self::clean( $raw[ $name ] ) : null;
			if ( null !== $text && '' !== $text && self::len( $text ) <= 120 ) {
				$context[ $name ] = $text;
			}
		}
		$utm     = array();
		$raw_utm = is_array( $input['utm'] ?? null ) ? $input['utm'] : array();
		foreach ( self::UTM_FIELDS as $name ) {
			$text = isset( $raw_utm[ $name ] ) ? self::clean( $raw_utm[ $name ] ) : null;
			if ( null !== $text && '' !== $text ) {
				$utm[ $name ] = self::cut( $text, 100 );
			}
		}
		$lang = 'ar' === ( $input['lang'] ?? '' ) ? 'ar' : 'en';
		$page = is_string( $input['page'] ?? null ) && preg_match( '#^/[^\s]{0,300}$#', $input['page'] ) ? $input['page'] : '/';

		return array(
			'lead' => array(
				'form'    => $key,
				'purpose' => (string) $form['purpose'],
				'title'   => $form['title'],
				'erp'     => $form['erp'],
				'lang'    => $lang,
				'page'    => rtrim( $url, '/' ) . $page,
				'at'      => $now,
				'contact' => $contact,
				'answers' => $answers,
				'context' => $context,
				'utm'     => $utm,
			),
		);
	}

	/**
	 * A catalog name (project, unit type or agent) in $lang, else the stored value.
	 *
	 * @param array  $spec  spec().
	 * @param string $group "projects" or "unitTypes".
	 * @param string $value Slug or id.
	 * @param string $lang  Language.
	 * @return string
	 */
	public static function catalog_name( array $spec, string $group, string $value, string $lang ): string {
		$names = $spec['catalog'][ $group ][ $value ] ?? null;
		return is_array( $names ) ? (string) ( $names[ $lang ] ?? $names['en'] ?? $value ) : $value;
	}

	/**
	 * The language the ERP's notes are written in (the site's main language).
	 *
	 * @param array $spec spec().
	 * @return string
	 */
	public static function notes_lang( array $spec ): string {
		return 'en' === ( $spec['notes_lang'] ?? 'ar' ) ? 'en' : 'ar';
	}

	/**
	 * Readable summary of a lead for the ERP (internal_notes / request_brief).
	 *
	 * @param array $lead validate()'s lead.
	 * @param array $spec spec().
	 * @return string
	 */
	public static function notes( array $lead, array $spec ): string {
		$lang  = self::notes_lang( $spec );
		$l     = self::LABELS[ $lang ];
		$lines = array(
			$l['form'] . ': ' . (string) ( $lead['title'][ $lang ] ?? $lead['form'] ),
			$l['page'] . ': ' . $lead['page'],
			$l['language'] . ': ' . $l[ $lead['lang'] ],
		);
		foreach ( $lead['context'] as $name => $value ) {
			if ( 'project' === $name ) {
				$value = self::catalog_name( $spec, 'projects', $value, $lang );
			} elseif ( 'unit_type' === $name ) {
				$value = self::catalog_name( $spec, 'unitTypes', $value, $lang );
			} elseif ( 'agent' === $name ) {
				$value = self::catalog_name( $spec, 'agents', $value, $lang );
			}
			$lines[] = $l[ $name ] . ': ' . $value;
		}
		foreach ( $lead['answers'] as $answer ) {
			if ( in_array( $answer['name'], array( 'name', 'phone', 'email' ), true ) ) {
				continue;
			}
			$value = $answer['value'];
			if ( is_bool( $value ) ) {
				$value = $value ? $l['yes'] : $l['no'];
			} elseif ( 'unit_type' === $answer['name'] ) {
				$value = self::catalog_name( $spec, 'unitTypes', $value, $lang );
			} elseif ( 'project' === $answer['name'] ) {
				$value = self::catalog_name( $spec, 'projects', $value, $lang );
			}
			$label   = (string) ( $answer['label'][ $lang ] ?? $answer['name'] );
			$lines[] = $label . ': ' . $value;
		}
		if ( $lead['utm'] ) {
			$pairs = array();
			foreach ( $lead['utm'] as $name => $value ) {
				$pairs[] = substr( $name, 4 ) . '=' . $value;
			}
			$lines[] = $l['campaign'] . ': ' . implode( ', ', $pairs );
		}
		return self::cut( implode( "\n", $lines ), 4000 );
	}

	/**
	 * What the lead is about: the project (in the notes' language) and unit, if the page named them.
	 *
	 * @param array $lead validate()'s lead.
	 * @param array $spec spec().
	 * @return string
	 */
	public static function subject( array $lead, array $spec ): string {
		$lang    = self::notes_lang( $spec );
		$project = isset( $lead['context']['project'] ) ? self::catalog_name( $spec, 'projects', $lead['context']['project'], $lang ) : '';
		return trim( $project . ( isset( $lead['context']['unit'] ) ? ' · ' . $lead['context']['unit'] : '' ), ' ·' );
	}

	/**
	 * The deal's title, as the bridge names it: the form's title and what the lead is about (or the name).
	 *
	 * @param array $lead validate()'s lead.
	 * @param array $spec spec().
	 * @return string
	 */
	public static function deal_title( array $lead, array $spec ): string {
		$lang    = self::notes_lang( $spec );
		$subject = self::subject( $lead, $spec );
		return self::cut( implode( ' · ', array_filter( array( (string) ( $lead['title'][ $lang ] ?? '' ), '' !== $subject ? $subject : $lead['contact']['name'] ) ) ), 200 );
	}

	/**
	 * The contact's tags: website, the form's purpose and key, its ERP tag and the project.
	 *
	 * @param array $lead validate()'s lead.
	 * @return string
	 */
	public static function tags( array $lead ): string {
		return implode(
			',',
			array_values(
				array_unique(
					array_filter(
						array( 'website', (string) $lead['purpose'], (string) $lead['form'], (string) ( $lead['erp']['tag'] ?? '' ), (string) ( $lead['context']['project'] ?? '' ) )
					)
				)
			)
		);
	}
}
