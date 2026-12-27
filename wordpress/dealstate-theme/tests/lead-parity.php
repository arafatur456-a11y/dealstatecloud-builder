<?php
/**
 * Holds the theme's lead checks (inc/Leads/Lead.php) to a static site's ERP bridge
 * (packages/bridge-php/php/lib/lead.php), so a form accepts and refuses the same things on both, and the ERP
 * gets the same notes, tags and deal title:
 *
 * 1. spec: each demo's forms, as the theme reads them, equal the bridge's forms.json (out/theme-fixtures/leads/specs.json,
 *    written by `npm run build:theme`);
 * 2. phone: Saudi, international, Arabic-Indic and malformed numbers normalise the same;
 * 3. submissions: for every form of every demo, a valid submission and many broken ones give the same errors,
 *    or the same lead, notes, tags and deal title.
 *
 *   php wordpress/dealstate-theme/tests/lead-parity.php [fixtures folder]
 *
 * @package DealState
 */

define( 'DEALSTATE_CLI', true );
define( 'DSB_BRIDGE', true );

$theme = dirname( __DIR__ );
$root  = dirname( $theme, 2 );
require $theme . '/inc/Leads/Lead.php';
require $root . '/packages/bridge-php/php/lib/version.php';
require $root . '/packages/bridge-php/php/lib/http.php';
require $root . '/packages/bridge-php/php/lib/lead.php';

use DealState\Leads\Lead;

$fixtures = $argv[1] ?? $root . '/out/theme-fixtures';
$bridge   = json_decode( (string) file_get_contents( $fixtures . '/leads/specs.json' ), true );
if ( ! is_array( $bridge ) ) {
	fwrite( STDERR, "No leads/specs.json in $fixtures: run npm run build:theme first.\n" );
	exit( 1 );
}

$failed = 0;
$checks = 0;
$leads  = 0;
$fail   = static function ( string $label, $want, $got ) use ( &$failed ): void {
	++$failed;
	if ( $failed <= 20 ) {
		$show = static function ( $value ): string {
			return substr( (string) json_encode( $value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE ), 0, 400 );
		};
		printf( "✗ %s\n    bridge: %s\n    theme:  %s\n", $label, $show( $want ), $show( $got ) );
	}
};
$canon  = static function ( $value ) use ( &$canon ) {
	if ( ! is_array( $value ) ) {
		return $value;
	}
	if ( array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) {
		ksort( $value );
	}
	return array_map( $canon, $value );
};

// 2. Phone numbers.
$numbers = array( '0501234567', '501234567', '+966501234567', '00966501234567', '966501234567', '٠٥٠١٢٣٤٥٦٧', '۰۵۰۱۲۳۴۵۶۷', '050 123 4567', '(050) 123-4567', '050.123.4567', '+966 50 123 4567', '0112345678', '+966112345678', '+96621234567', '+966920012345', '+9668001234567', '+966401234567', '0401234567', '+447911123456', '+12025550123', '+1', '12345', '', 'abc', '05012345678', '+966 5', '+0966501234567', '+9665012345', '920012345', '+966 9200 12345', '00447911123456', '+966-50-123-4567', "050\t1234567" );
foreach ( $numbers as $number ) {
	++$checks;
	if ( dsb_phone( $number ) !== Lead::phone( $number ) ) {
		$fail( "phone $number", dsb_phone( $number ), Lead::phone( $number ) );
	}
}

$url = 'https://www.example.com';
$now = 1797000000;
foreach ( $bridge as $design => $bridge_spec ) {
	$site  = json_decode( (string) file_get_contents( "$theme/dist/designs/$design/demo/site.json" ), true );
	$spec  = Lead::spec( $site['config'], $site['content'] );
	$want  = $bridge_spec;
	unset( $want['version'] );
	++$checks;
	if ( $canon( $want ) !== $canon( $spec ) ) {
		$fail( "$design spec", $want, $spec );
		continue;
	}

	// 3. Submissions.
	foreach ( $spec['forms'] as $key => $form ) {
		$good = array();
		foreach ( $form['fields'] as $field ) {
			switch ( $field['kind'] ) {
				case 'email':
					$good[ $field['name'] ] = 'Sara.Ahmed@Example.com';
					break;
				case 'phone':
					$good[ $field['name'] ] = '050 123 4567';
					break;
				case 'select':
					$good[ $field['name'] ] = is_array( $field['options'] ) && $field['options'] ? end( $field['options'] ) : 'Any';
					break;
				case 'date':
					$good[ $field['name'] ] = '2027-02-14';
					break;
				case 'textarea':
					$good[ $field['name'] ] = "First line\r\nSecond line\twith a tab";
					break;
				case 'checkbox':
					$good[ $field['name'] ] = true;
					break;
				default:
					$good[ $field['name'] ] = 'name' === $field['name'] ? '  سارة أحمد  ' : 'Text';
			}
		}
		$good['consent'] = 'on';
		$project         = array_key_first( $spec['catalog']['projects'] );
		$unit_type       = array_key_first( $spec['catalog']['unitTypes'] );
		$agent           = array_key_first( $spec['catalog']['agents'] );
		$base            = array(
			'form'   => $key,
			'lang'   => 'ar',
			'page'   => '/ar/contact/',
			'fields' => $good + array_filter(
				array(
					'project'   => $project,
					'unit'      => 'A-1204',
					'unit_type' => $unit_type,
					'property'  => str_repeat( 'x', 121 ),
					'agent'     => $agent,
					'brochure'  => "brochure\x01.pdf",
				)
			),
			'utm'    => array(
				'utm_source'   => 'google',
				'utm_campaign' => str_repeat( 'c', 150 ),
				'utm_medium'   => array( 'x' ),
			),
		);
		$cases           = array( 'valid' => $base );
		$cases['en']     = array_merge( $base, array( 'lang' => 'en', 'page' => 'not a path' ) );
		$cases['bare']   = array(
			'form'   => $key,
			'fields' => $good,
		);
		$cases['nofields'] = array( 'form' => $key );
		$cases['unknown']  = array_merge( $base, array( 'form' => 'nope' ) );
		$cases['noform']   = array_merge( $base, array( 'form' => array( $key ) ) );
		$cases['consent']  = $base;
		unset( $cases['consent']['fields']['consent'] );
		foreach ( $form['fields'] as $field ) {
			$name = $field['name'];
			foreach (
				array(
					'empty'   => '',
					'spaces'  => '   ',
					'missing' => null,
					'array'   => array( 'a' ),
					'bool'    => false,
					'number'  => 501234567,
					'badutf8' => "\xC3\x28",
					'long'    => str_repeat( 'ب', 'textarea' === $field['kind'] ? 3001 : 201 ),
					'name121' => str_repeat( 'n', 121 ),
					'phone'   => '12345',
					'email'   => 'not-an-email',
					'date'    => '2027-02-30',
					'option'  => 'not-an-option',
					'control' => "a\x00b\x1Fc",
				) as $label => $value
			) {
				$input = $base;
				if ( null === $value ) {
					unset( $input['fields'][ $name ] );
				} else {
					$input['fields'][ $name ] = $value;
				}
				$cases[ "$name:$label" ] = $input;
			}
		}
		foreach ( $cases as $label => $input ) {
			++$checks;
			$a = dsb_validate_lead( $input, $bridge_spec, array( 'url' => $url ), $now );
			$b = Lead::validate( $input, $spec, $url, $now );
			if ( $canon( $a ) !== $canon( $b ) ) {
				$fail( "$design/$key $label", $a, $b );
				continue;
			}
			if ( isset( $a['lead'] ) ) {
				++$checks;
				++$leads;
				$events = dsb_lead_events( 7, $a['lead'], $bridge_spec );
				$got    = array(
					'notes' => Lead::notes( $b['lead'], $spec ),
					'tags'  => Lead::tags( $b['lead'] ),
					'title' => $spec['forms'][ $key ]['erp']['stage'] ? Lead::deal_title( $b['lead'], $spec ) : null,
					'brief' => $spec['forms'][ $key ]['erp']['stage'] ? Lead::subject( $b['lead'], $spec ) : null,
				);
				$exp    = array(
					'notes' => $events[0]['record']['internal_notes'],
					'tags'  => $events[0]['record']['tags'],
					'title' => $events[1]['record']['title'] ?? null,
					'brief' => $events[1]['record']['property_title'] ?? null,
				);
				if ( $exp !== $got ) {
					$fail( "$design/$key $label notes", $exp, $got );
				}
			}
		}
	}
}

printf( "%s lead parity: %d checks (%d accepted leads), %d failed\n", $failed ? '✗' : '✓', $checks, $leads, $failed );
if ( $leads < 100 ) {
	echo "✗ too few accepted leads were compared\n";
	exit( 1 );
}
exit( $failed ? 1 : 0 );
