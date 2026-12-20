<?php
/**
 * Page head and the design's header.
 *
 * @package DealState
 */

defined( 'ABSPATH' ) || exit;

$dealstate_page = DealState\Theme::page();
$dealstate_meta = $dealstate_page ? $dealstate_page['page'] : null;
?>
<!doctype html>
<html lang="<?php echo esc_attr( DealState\Theme::lang() ); ?>" dir="<?php echo 'ar' === DealState\Theme::lang() ? 'rtl' : 'ltr'; ?>" class="no-js<?php echo $dealstate_meta && $dealstate_meta['motionClass'] ? ' ' . esc_attr( $dealstate_meta['motionClass'] ) : ''; ?>"<?php echo $dealstate_meta ? ' data-digits="' . esc_attr( $dealstate_meta['digits'] ) . '"' : ''; ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php
wp_body_open();
if ( $dealstate_page ) {
	$dealstate_templates = DealState\Theme::templates();
	// Rendered by mustache.php from the design's templates, which escape every value they print.
	// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
	// The same bytes as the static sites' layout (core/layout), line breaks included.
	echo '<a class="skip-link" href="#main">' . esc_html( (string) $dealstate_page['layout']->t->skip ) . "</a>\n";
	echo $dealstate_templates->partial( 'core/sprite', $dealstate_page['layout'] );
	echo $dealstate_templates->partial( 'header', $dealstate_page['layout'] );
	// phpcs:enable
}
?>
<main id="main">
