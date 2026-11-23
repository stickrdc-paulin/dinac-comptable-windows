<?php
/**
 * Plugin Name: STICK TTH — progressive images (accueil)
 * Description: Sur la une, ne charge vraiment que les images proches du viewport (data-src + IntersectionObserver). Qualité photo inchangée ; LCP hero reste eager.
 * Author: STICK RDC
 * Version: 1.1.0
 *
 * @package StickTictache
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Accueil public uniquement.
 *
 * @return bool
 */
function stick_tth_home_prog_is_target() {
	if ( is_admin() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
		return false;
	}
	if ( function_exists( 'wp_is_json_request' ) && wp_is_json_request() ) {
		return false;
	}
	if ( ! did_action( 'wp' ) ) {
		return false;
	}
	return is_front_page();
}

/**
 * Placeholder SVG neutre (pas de compression photo) — réserve le layout (CLS).
 *
 * @param int $w Largeur.
 * @param int $h Hauteur.
 * @return string
 */
function stick_tth_home_prog_placeholder( $w = 3, $h = 2 ) {
	$w = max( 1, (int) $w );
	$h = max( 1, (int) $h );
	$svg = sprintf(
		"<svg xmlns='http://www.w3.org/2000/svg' width='%d' height='%d' viewBox='0 0 %d %d'></svg>",
		$w,
		$h,
		$w,
		$h
	);
	return 'data:image/svg+xml,' . rawurlencode( $svg );
}

/**
 * Attributs image WP : hors LCP, reporter le vrai fichier en data-src.
 *
 * @param array<string,string> $attr       Attributs.
 * @param WP_Post              $attachment Attachment.
 * @param string|int[]         $size       Taille.
 * @return array<string,string>
 */
function stick_tth_home_prog_image_attrs( $attr, $attachment, $size ) {
	unset( $attachment, $size );

	if ( ! stick_tth_home_prog_is_target() || ! is_array( $attr ) ) {
		return $attr;
	}

	$loading = isset( $attr['loading'] ) ? strtolower( (string) $attr['loading'] ) : '';
	$fp      = isset( $attr['fetchpriority'] ) ? strtolower( (string) $attr['fetchpriority'] ) : '';
	$class   = isset( $attr['class'] ) ? strtolower( (string) $attr['class'] ) : '';

	if ( false !== strpos( $class, 'tth-logo' ) || false !== strpos( $class, 'cookieadmin' ) ) {
		return $attr;
	}

	// Hero LCP : garder le fichier réel.
	if ( 'eager' === $loading || 'high' === $fp ) {
		if ( empty( $attr['decoding'] ) ) {
			$attr['decoding'] = 'async';
		}
		return $attr;
	}

	$src = isset( $attr['src'] ) ? (string) $attr['src'] : '';
	if ( '' === $src || 0 === strpos( $src, 'data:' ) ) {
		$attr['loading']       = 'lazy';
		$attr['decoding']      = 'async';
		$attr['fetchpriority'] = 'low';
		return $attr;
	}

	$width  = isset( $attr['width'] ) ? (int) $attr['width'] : 3;
	$height = isset( $attr['height'] ) ? (int) $attr['height'] : 2;

	$attr['data-src'] = $src;
	if ( ! empty( $attr['srcset'] ) ) {
		$attr['data-srcset'] = $attr['srcset'];
		unset( $attr['srcset'] );
	}
	$attr['src']           = stick_tth_home_prog_placeholder( $width, $height );
	$attr['loading']       = 'lazy';
	$attr['decoding']      = 'async';
	$attr['fetchpriority'] = 'low';
	$attr['class']         = trim( ( isset( $attr['class'] ) ? (string) $attr['class'] : '' ) . ' tth-prog-lazy' );

	return $attr;
}
add_filter( 'wp_get_attachment_image_attributes', 'stick_tth_home_prog_image_attrs', 40, 3 );

/**
 * Filet HTML : transforme les <img> restants (rail/stream hors helper, etc.).
 *
 * @param string $html HTML image.
 * @return string
 */
function stick_tth_home_prog_img_html( $html ) {
	if ( ! stick_tth_home_prog_is_target() || ! is_string( $html ) || '' === $html ) {
		return $html;
	}
	if ( false !== strpos( $html, 'data-src=' ) || false !== strpos( $html, 'tth-prog-lazy' ) ) {
		return $html;
	}
	if ( false !== strpos( $html, 'fetchpriority="high"' ) || false !== strpos( $html, "fetchpriority='high'" ) ) {
		return $html;
	}
	if ( preg_match( '/\bloading\s*=\s*[\'"]eager[\'"]/i', $html ) ) {
		return $html;
	}
	if ( ! preg_match( '/\bsrc\s*=\s*([\'"])(https?:\/\/.*?)\1/i', $html, $sm ) ) {
		return $html;
	}

	$src    = $sm[2];
	$width  = 3;
	$height = 2;
	if ( preg_match( '/\bwidth\s*=\s*[\'"]?(\d+)/i', $html, $wm ) ) {
		$width = (int) $wm[1];
	}
	if ( preg_match( '/\bheight\s*=\s*[\'"]?(\d+)/i', $html, $hm ) ) {
		$height = (int) $hm[1];
	}

	$srcset = '';
	if ( preg_match( '/\bsrcset\s*=\s*([\'"])(.*?)\1/i', $html, $ssm ) ) {
		$srcset = $ssm[2];
	}

	$html = preg_replace( '/\s+src\s*=\s*([\'"]).*?\1/i', '', $html, 1 );
	$html = preg_replace( '/\s+srcset\s*=\s*([\'"]).*?\1/i', '', $html, 1 );
	$html = preg_replace( '/\s+loading\s*=\s*([\'"]).*?\1/i', '', $html, 1 );
	$html = preg_replace( '/\s+fetchpriority\s*=\s*([\'"]).*?\1/i', '', $html, 1 );
	$html = preg_replace( '/\s+decoding\s*=\s*([\'"]).*?\1/i', '', $html, 1 );

	if ( preg_match( '/\bclass\s*=\s*([\'"])(.*?)\1/i', $html, $cm ) ) {
		$html = preg_replace(
			'/\bclass\s*=\s*([\'"])(.*?)\1/i',
			'class="' . esc_attr( trim( $cm[2] . ' tth-prog-lazy' ) ) . '"',
			$html,
			1
		);
	} else {
		$html = preg_replace( '/<img\b/i', '<img class="tth-prog-lazy"', $html, 1 );
	}

	$ph   = stick_tth_home_prog_placeholder( $width, $height );
	$head = '<img src="' . esc_attr( $ph ) . '" data-src="' . esc_url( $src ) . '"';
	if ( '' !== $srcset ) {
		$head .= ' data-srcset="' . esc_attr( $srcset ) . '"';
	}
	$head .= ' loading="lazy" decoding="async" fetchpriority="low"';

	return preg_replace( '/<img\b/i', $head, $html, 1 );
}
add_filter( 'post_thumbnail_html', 'stick_tth_home_prog_img_html', 50 );

/**
 * Fond neutre pendant le placeholder (pas de compression photo).
 */
function stick_tth_home_prog_print_css() {
	if ( ! stick_tth_home_prog_is_target() ) {
		return;
	}
	echo '<style id="tth-home-prog-lazy-css">img.tth-prog-lazy:not(.tth-prog-lazy--ready){background:#dfe3e8}</style>' . "\n";
}
add_action( 'wp_head', 'stick_tth_home_prog_print_css', 40 );

/**
 * JS minimal : hydrate data-src quand l’image approche le viewport.
 */
function stick_tth_home_prog_print_js() {
	if ( ! stick_tth_home_prog_is_target() ) {
		return;
	}
	?>
<script id="tth-home-prog-lazy">
(function(){
	'use strict';
	function hydrate(img){
		if(!img||img.dataset.tthProgDone){return;}
		var src=img.getAttribute('data-src');
		if(!src){return;}
		img.dataset.tthProgDone='1';
		var srcset=img.getAttribute('data-srcset');
		if(srcset){img.setAttribute('srcset',srcset);}
		img.setAttribute('src',src);
		img.removeAttribute('data-src');
		img.removeAttribute('data-srcset');
		img.classList.add('tth-prog-lazy--ready');
	}
	function observeAll(root){
		var nodes=(root||document).querySelectorAll('img.tth-prog-lazy[data-src]');
		if(!nodes.length){return;}
		if(!('IntersectionObserver' in window)){
			nodes.forEach(hydrate);
			return;
		}
		var io=new IntersectionObserver(function(entries){
			entries.forEach(function(entry){
				if(entry.isIntersecting||entry.intersectionRatio>0){
					hydrate(entry.target);
					io.unobserve(entry.target);
				}
			});
		},{rootMargin:'240px 0px',threshold:0.01});
		nodes.forEach(function(img){io.observe(img);});
	}
	function hydrateVisibleUne(){
		document.querySelectorAll('.tth-hero.is-une-active img.tth-prog-lazy[data-src], .tth-stream-card:not([hidden]) img.tth-prog-lazy[data-src]').forEach(hydrate);
		observeAll(document);
	}
	function boot(){
		observeAll(document);
		document.addEventListener('tth:une-change',hydrateVisibleUne);
		var pack=document.querySelector('.tth-home-pack');
		if(pack&&'MutationObserver' in window){
			var mo=new MutationObserver(hydrateVisibleUne);
			mo.observe(pack,{subtree:true,attributes:true,attributeFilter:['class','hidden'],childList:true});
		}
	}
	if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',boot);}
	else{boot();}
})();
</script>
	<?php
}
add_action( 'wp_footer', 'stick_tth_home_prog_print_js', 5 );
