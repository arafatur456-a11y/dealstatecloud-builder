<?php
/**
 * Lead forms as templates see them, matching packages/renderer/src/forms-vm.ts.
 *
 * @package DealState
 */

namespace DealState\Render;

defined( 'ABSPATH' ) || defined( 'DEALSTATE_CLI' ) || exit;

/**
 * A form's fields, options and hidden values for {{> lead-form}}.
 */
final class FormView {
	/** Where a static site's forms send leads; the theme passes its own (Leads\Intake::endpoint()). */
	const LEAD_ENDPOINT = '/erp-bridge/index.php?route=lead';

	/** Same as the renderer's PHONE_PATTERN (compiled by browsers with the v flag). */
	const PHONE_PATTERN = '[0-9٠-٩۰-۹+ \(\)\-]{8,20}';

	/**
	 * Options filled from the site's content.
	 *
	 * @param string|null $source "units.types", "projects", "properties.types" or "properties.cities".
	 * @param array       $ctx    Form context (see build()).
	 * @param Locale      $locale Locale.
	 * @return array
	 */
	private static function options_from( ?string $source, array $ctx, Locale $locale ): array {
		$lang    = $locale->lang;
		$content = $ctx['content'];
		switch ( $source ) {
			case 'units.types':
				if ( ! empty( $ctx['project'] ) ) {
					return array_map(
						static function ( $t ) {
							return array(
								'value' => $t['id'],
								'label' => $t['label'],
							);
						},
						$ctx['project']['unitTypes']
					);
				}
				$types = array();
				foreach ( $content['projects'] as $project ) {
					foreach ( $project['unitTypes'] as $t ) {
						$types[ '#' . $t['id'] ] = array(
							'value' => $t['id'],
							'label' => $t['label'][ $lang ],
						);
					}
				}
				return array_values( $types );
			case 'projects':
				return array_map(
					static function ( $p ) use ( $lang ) {
						return array(
							'value' => $p['slug'],
							'label' => $p['name'][ $lang ],
						);
					},
					$content['projects']
				);
			case 'properties.types':
				return array_map(
					static function ( $type ) use ( $locale ) {
						return array(
							'value' => $type,
							'label' => $locale->t( 'type.' . $type ),
						);
					},
					array_values( array_unique( array_column( $content['properties'], 'type' ) ) )
				);
			case 'properties.cities':
				$cities = array();
				foreach ( $content['properties'] as $p ) {
					$cities[ '#' . $p['city']['en'] ] = array(
						'value' => $p['city']['en'],
						'label' => $p['city'][ $lang ],
					);
				}
				return array_values( $cities );
			default:
				return array();
		}
	}

	/**
	 * A form's view model.
	 *
	 * @param string $key    Form key in the site config.
	 * @param array  $form   The form (LeadForm).
	 * @param array  $ctx    idPrefix, content, project (slug, unitTypes) or null, property slug or null, agent slug or null, download.
	 * @param Locale $locale Locale.
	 * @param string $endpoint Where the form posts.
	 * @return array
	 */
	public static function build( string $key, array $form, array $ctx, Locale $locale, string $endpoint = self::LEAD_ENDPOINT ): array {
		$lang   = $locale->lang;
		$fields = array();
		foreach ( $form['fields'] as $field ) {
			$base = array(
				'id'          => $ctx['idPrefix'] . '-' . $field['name'],
				'name'        => $field['name'],
				'label'       => $field['label'][ $lang ],
				'required'    => $field['required'],
				'placeholder' => $field['placeholder'][ $lang ] ?? '',
			);
			switch ( $field['kind'] ) {
				case 'textarea':
					$fields[] = $base + array( 'isTextarea' => true );
					break;
				case 'select':
					$fields[] = $base + array(
						'isSelect'          => true,
						'placeholderOption' => $locale->t( 'select' ),
						'options'           => ! empty( $field['options'] )
							? array_map(
								static function ( $o ) use ( $lang ) {
									return array(
										'value' => $o['value'],
										'label' => $o['label'][ $lang ],
									);
								},
								$field['options']
							)
							: self::options_from( $field['optionsFrom'] ?? null, $ctx, $locale ),
					);
					break;
				case 'checkbox':
					$fields[] = $base + array( 'isCheckbox' => true );
					break;
				default:
					$inputs   = array(
						'text'  => array(
							'inputType'    => 'text',
							'autocomplete' => 'name' === $field['name'] ? 'name' : '',
						),
						'email' => array(
							'inputType'    => 'email',
							'autocomplete' => 'email',
							'inputmode'    => 'email',
						),
						'phone' => array(
							'inputType'    => 'tel',
							'autocomplete' => 'tel',
							'inputmode'    => 'tel',
							'pattern'      => self::PHONE_PATTERN,
						),
						'date'  => array( 'inputType' => 'date' ),
					);
					$fields[] = $base + array( 'isInput' => true ) + ( $inputs[ $field['kind'] ] ?? array() );
			}
		}
		if ( ! empty( $form['consent'] ) ) {
			$fields[] = array(
				'id'          => $ctx['idPrefix'] . '-consent',
				'name'        => 'consent',
				'label'       => $form['consent'][ $lang ],
				'required'    => true,
				'placeholder' => '',
				'isCheckbox'  => true,
			);
		}
		$hidden = array(
			array(
				'name'  => 'purpose',
				'value' => $form['purpose'],
			),
		);
		if ( ! empty( $ctx['project'] ) ) {
			$hidden[] = array(
				'name'  => 'project',
				'value' => $ctx['project']['slug'],
			);
		}
		if ( ! empty( $ctx['property'] ) ) {
			$hidden[] = array(
				'name'  => 'property',
				'value' => $ctx['property'],
			);
		}
		if ( ! empty( $ctx['agent'] ) ) {
			$hidden[] = array(
				'name'  => 'agent',
				'value' => $ctx['agent'],
			);
		}
		return array(
			'id'            => $ctx['idPrefix'] . '-form',
			'key'           => $key,
			'endpoint'      => $endpoint,
			'purpose'       => $form['purpose'],
			'title'         => $form['title'][ $lang ],
			'intro'         => $form['intro'][ $lang ] ?? '',
			'submitLabel'   => $form['submitLabel'][ $lang ],
			'success'       => $form['success'][ $lang ],
			'downloadLabel' => $locale->t( 'download' ),
			'download'      => $ctx['download'] ?? '',
			'fields'        => $fields,
			'hidden'        => $hidden,
		);
	}
}
