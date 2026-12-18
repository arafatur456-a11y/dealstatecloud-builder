<?php
/**
 * Page head and the design's header.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

$dealstate_demo = DealState\Theme::demo();
$dealstate_page = $dealstate_demo ? $dealstate_demo->layout->page : null;
?>
<!doctype html>
<html lang="<?php echo esc_attr( DealState\Theme::lang() ); ?>" dir="<?php echo 'ar' === DealState\Theme::lang() ? 'rtl' : 'ltr'; ?>" class="no-js<?php echo $dealstate_page && $dealstate_page->motionClass ? ' ' . esc_attr( (string) $dealstate_page->motionClass ) : ''; ?>"<?php echo $dealstate_page ? ' data-digits="' . esc_attr( (string) $dealstate_page->digits ) . '"' : ''; ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body <?php body_class( 'page page--home' ); ?>>
<?php
wp_body_open();
if ( $dealstate_demo ) {
	$dealstate_templates = DealState\Theme::templates();
	// Rendered by mustache.php from the design's templates, which escape every value they print.
	// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
	echo '<a class="skip-link" href="#main">' . esc_html( (string) $dealstate_demo->layout->t->skip ) . '</a>';
	echo $dealstate_templates->partial( 'core/sprite', $dealstate_demo->layout );
	echo $dealstate_templates->partial( 'header', $dealstate_demo->layout );
	// phpcs:enable
}
?>
<main id="main">
