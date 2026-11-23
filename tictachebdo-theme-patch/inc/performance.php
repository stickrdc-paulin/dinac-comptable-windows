<?php
/**
 * Optimisations légères Core Web Vitals / chargement.
 * Objectif : accélérer le LCP mobile sans dégrader la qualité visuelle.
 *
 * @package Tictachebdo
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Preconnect / dns-prefetch pour polices et scripts tiers.
 *
 * @param array<int|string, mixed> $urls           URLs.
 * @param string                   $relation_type Type de hint.
 * @return array<int|string, mixed>
 */
function tictachebdo_resource_hints( $urls, $relation_type ) {
	if ( 'preconnect' === $relation_type ) {
		$urls[] = array(
			'href'        => 'https://fonts.googleapis.com',
			'crossorigin' => 'anonymous',
		);
		$urls[] = array(
			'href'        => 'https://fonts.gstatic.com',
			'crossorigin' => 'anonymous',
		);
	}

	if ( 'dns-prefetch' === $relation_type ) {
		$urls[] = 'https://www.googletagmanager.com';
	}

	return $urls;
}
add_filter( 'wp_resource_hints', 'tictachebdo_resource_hints', 10, 2 );

/**
 * Prefetch DNS AdSense uniquement après idle (évite connexion trop tôt).
 *
 * @param array<int|string, mixed> $urls           URLs.
 * @param string                   $relation_type Type de hint.
 * @return array<int|string, mixed>
 */
function tictachebdo_trim_early_ads_hints( $urls, $relation_type ) {
	if ( 'dns-prefetch' !== $relation_type ) {
		return $urls;
	}

	return array_values(
		array_filter(
			(array) $urls,
			static function ( $url ) {
				$host = is_array( $url ) ? (string) ( $url['href'] ?? '' ) : (string) $url;
				return false === strpos( $host, 'googlesyndication.com' );
			}
		)
	);
}
add_filter( 'wp_resource_hints', 'tictachebdo_trim_early_ads_hints', 20, 2 );

/**
 * display=swap explicite sur Google Fonts.
 *
 * @param string $src    URL de la feuille de style.
 * @param string $handle Handle WordPress.
 * @return string
 */
function tictachebdo_font_display_swap( $src, $handle ) {
	if ( 'tictachebdo-fonts' === $handle && false === strpos( $src, 'display=' ) ) {
		$src = add_query_arg( 'display', 'swap', $src );
	}

	return $src;
}
add_filter( 'style_loader_src', 'tictachebdo_font_display_swap', 10, 2 );

/**
 * Réduit le JS inutile en front (emojis, embeds).
 */
function tictachebdo_trim_wp_assets() {
	if ( is_admin() || ( function_exists( 'tictachebdo_is_technical_request' ) && tictachebdo_is_technical_request() ) ) {
		return;
	}

	remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
	remove_action( 'wp_print_styles', 'print_emoji_styles' );
	wp_deregister_script( 'wp-embed' );
}
add_action( 'init', 'tictachebdo_trim_wp_assets' );

/**
 * fetchpriority="high" sur la vignette à la une des articles.
 *
 * @param string               $html              HTML image.
 * @param int                  $post_id           ID article.
 * @param int                  $post_thumbnail_id ID vignette.
 * @param string               $size              Taille.
 * @param array<string,string> $attr              Attributs.
 * @return string
 */
function tictachebdo_lcp_post_thumbnail( $html, $post_id, $post_thumbnail_id, $size, $attr ) {
	if ( is_singular( 'post' ) && (int) get_queried_object_id() === (int) $post_id && in_array( $size, array( 'large', 'full', 'tth-featured' ), true ) ) {
		if ( false === strpos( $html, 'fetchpriority=' ) ) {
			$html = str_replace( '<img ', '<img fetchpriority="high" ', $html );
		}
	}

	return $html;
}
add_filter( 'post_thumbnail_html', 'tictachebdo_lcp_post_thumbnail', 10, 5 );

/**
 * Preload de la seule image LCP de l’accueil (qualité large inchangée).
 */
function tictachebdo_preload_home_lcp_image() {
	if ( is_admin() || ! is_front_page() ) {
		return;
	}

	if ( ! function_exists( 'tictachebdo_get_home_une_pack_ids' ) ) {
		return;
	}

	$ids = tictachebdo_get_home_une_pack_ids( 1 );
	if ( empty( $ids[0] ) ) {
		return;
	}

	$thumb_id = (int) get_post_thumbnail_id( (int) $ids[0] );
	if ( $thumb_id <= 0 ) {
		return;
	}

	$src = wp_get_attachment_image_src( $thumb_id, 'large' );
	if ( ! $src || empty( $src[0] ) ) {
		$src = wp_get_attachment_image_src( $thumb_id, 'medium_large' );
	}
	if ( ! $src || empty( $src[0] ) ) {
		return;
	}

	$srcset = wp_get_attachment_image_srcset( $thumb_id, 'large' );
	$sizes  = '(max-width: 768px) 100vw, 768px';

	if ( $srcset ) {
		printf(
			'<link rel="preload" as="image" href="%1$s" imagesrcset="%2$s" imagesizes="%3$s" fetchpriority="high" />' . "\n",
			esc_url( $src[0] ),
			esc_attr( $srcset ),
			esc_attr( $sizes )
		);
		return;
	}

	printf(
		'<link rel="preload" as="image" href="%1$s" fetchpriority="high" />' . "\n",
		esc_url( $src[0] )
	);
}
add_action( 'wp_head', 'tictachebdo_preload_home_lcp_image', 2 );

/**
 * Plafond srcset accueil : évite les originaux panoramiques trop lourds, garde la netteté mobile.
 *
 * @param int $max Largeur max.
 * @return int
 */
function tictachebdo_front_max_srcset_width( $max ) {
	if ( ! is_admin() && is_front_page() ) {
		return 960;
	}
	return (int) $max;
}
add_filter( 'max_srcset_image_width', 'tictachebdo_front_max_srcset_width' );

/**
 * Sur l’accueil : defer les scripts non critiques (garde jQuery sync).
 *
 * @param string $tag    Balise script.
 * @param string $handle Handle.
 * @param string $src    URL.
 * @return string
 */
function tictachebdo_defer_home_noncritical_scripts( $tag, $handle, $src ) {
	if ( is_admin() || ! is_front_page() ) {
		return $tag;
	}

	$keep_sync = array( 'jquery', 'jquery-core', 'jquery-migrate' );
	if ( in_array( $handle, $keep_sync, true ) ) {
		return $tag;
	}

	if ( false !== strpos( $tag, ' defer' ) || false !== strpos( $tag, ' async' ) ) {
		return $tag;
	}

	return str_replace( ' src=', ' defer src=', $tag );
}
add_filter( 'script_loader_tag', 'tictachebdo_defer_home_noncritical_scripts', 20, 3 );

/**
 * Accueil : iframe AdSense / embeds en lazy (moins de contention LCP).
 *
 * @param string $content HTML.
 * @return string
 */
function tictachebdo_lazy_home_iframes( $content ) {
	if ( is_admin() || ! is_front_page() || ! is_string( $content ) || '' === $content ) {
		return $content;
	}

	if ( false === stripos( $content, '<iframe' ) ) {
		return $content;
	}

	return preg_replace_callback(
		'/<iframe\b([^>]*)>/i',
		static function ( $m ) {
			$attrs = $m[1];
			if ( preg_match( '/\bloading\s*=/i', $attrs ) ) {
				return $m[0];
			}
			return '<iframe loading="lazy"' . $attrs . '>';
		},
		$content
	);
}
add_filter( 'the_content', 'tictachebdo_lazy_home_iframes', 40 );

/**
 * Note : le chargement progressif réel de la une (src → data-src + IntersectionObserver)
 * est assuré par le mu-plugin `stick-tth-home-progressive-images.php` (LCP hero conservé eager).
 * Les cartes stream/rail passent par `tictachebdo_get_post_thumbnail_html()` (lazy explicite).
 */

/**
 * Cache court de l’accueil pour les visiteurs anonymes.
 */
function tictachebdo_front_page_cache_headers() {
	if ( is_admin() || is_user_logged_in() || ! is_front_page() ) {
		return;
	}

	if ( headers_sent() ) {
		return;
	}

	header( 'Cache-Control: public, max-age=180' );
}
add_action( 'send_headers', 'tictachebdo_front_page_cache_headers' );

/**
 * Dashicons inutiles hors admin / barre d’outils.
 */
function tictachebdo_dequeue_public_dashicons() {
	if ( is_admin() || is_user_logged_in() || ( function_exists( 'tictachebdo_is_technical_request' ) && tictachebdo_is_technical_request() ) ) {
		return;
	}

	wp_dequeue_style( 'dashicons' );
}
add_action( 'wp_enqueue_scripts', 'tictachebdo_dequeue_public_dashicons', 100 );

/**
 * Lecteur vidéo dans les articles (sans CSS collé dans le contenu).
 */
function tictachebdo_local_video_css() {
	if ( is_admin() ) {
		return;
	}

	echo '<style id="tth-local-video">';
	echo '.tth-article:has(.tth-local-video) .tth-article-thumb{display:none!important}';
	echo '.tth-local-video{margin:1.25rem 0;width:100%;max-width:100%;background:#000;aspect-ratio:16/9;min-height:220px;overflow:hidden}';
	echo '.tth-local-video video{display:block;width:100%!important;height:100%!important;min-height:220px;max-width:100%;object-fit:contain;background:#000}';
	echo '</style>' . "\n";
}
add_action( 'wp_head', 'tictachebdo_local_video_css', 40 );
