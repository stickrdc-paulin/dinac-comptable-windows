<?php
/**
 * SEO de base — accueil, pages système.
 *
 * @package Tictachebdo
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Description SEO de la page d’accueil (page statique « Home »).
 *
 * @return string
 */
function tictachebdo_front_page_seo_description() {
	return 'TIC-TAC HEBDO — portail de presse congolais à Goma. Politique, société, sécurité et analyses. Au-delà des faits. Groupe de presse TIC-TAC, STICK RDC SARLU.';
}

/**
 * Extrait accueil pour SiteSEO (%%post_excerpt%% sur la page statique).
 *
 * @param string  $excerpt Extrait courant.
 * @param WP_Post $post    Publication.
 * @return string
 */
function tictachebdo_front_page_excerpt_for_seo( $excerpt, $post ) {
	if ( ! $post instanceof WP_Post ) {
		return $excerpt;
	}

	$front_id = (int) get_option( 'page_on_front' );
	if ( $front_id > 0 && (int) $post->ID === $front_id && '' === trim( (string) $excerpt ) ) {
		return tictachebdo_front_page_seo_description();
	}

	return $excerpt;
}
add_filter( 'get_the_excerpt', 'tictachebdo_front_page_excerpt_for_seo', 10, 2 );

/**
 * Balise Google Search Console (meta verification).
 */
function tictachebdo_google_site_verification_meta() {
	if ( tictachebdo_is_technical_request() ) {
		return;
	}

	$code = trim( (string) get_theme_mod( 'tictachebdo_google_site_verification', '' ) );
	if ( '' === $code ) {
		return;
	}

	$code = preg_replace( '/[^a-zA-Z0-9_\-]/', '', $code );
	if ( '' === $code ) {
		return;
	}

	echo '<meta name="google-site-verification" content="' . esc_attr( $code ) . '" />' . "\n";
}
add_action( 'wp_head', 'tictachebdo_google_site_verification_meta', 1 );

/**
 * Titre document accueil plus descriptif.
 *
 * @param array<string,string> $parts Parties du titre.
 * @return array<string,string>
 */
function tictachebdo_document_title_parts( $parts ) {
	if ( is_front_page() && ! is_paged() ) {
		$parts['title'] = 'TIC-TAC HEBDO — Information au-delà des faits';
		unset( $parts['tagline'], $parts['site'] );
	}

	return $parts;
}
add_filter( 'document_title_parts', 'tictachebdo_document_title_parts', 999 );

/**
 * Titre document accueil — priorité sur SiteSEO / page « Home ».
 *
 * @param string $title Titre calculé.
 * @return string
 */
function tictachebdo_pre_get_document_title( $title ) {
	if ( is_front_page() && ! is_paged() ) {
		return 'TIC-TAC HEBDO — Information au-delà des faits';
	}

	return $title;
}
add_filter( 'pre_get_document_title', 'tictachebdo_pre_get_document_title', 999 );

/**
 * Titre SEO (SiteSEO) sur l’accueil.
 *
 * @param string $title Titre calculé par le plugin.
 * @return string
 */
function tictachebdo_siteseo_home_title( $title ) {
	return tictachebdo_pre_get_document_title( $title );
}
add_filter( 'siteseo_titles_the_title', 'tictachebdo_siteseo_home_title', 999 );
add_filter( 'siteseo_titles_title', 'tictachebdo_siteseo_home_title', 999 );

/**
 * Ne pas indexer pages système / auth / paramètres de redirection.
 *
 * @param array<string,bool|string> $robots Directives robots.
 * @return array<string,bool|string>
 */
function tictachebdo_noindex_system_pages( $robots ) {
	$noindex = false;

	if ( is_page( array( 'sample-page', 'inscription', 'connexion', 'mon-compte', 'rediger', 'statistiques', 'selection-numero', 'proposer-une-correction' ) ) ) {
		$noindex = true;
	}

	if ( ! $noindex && function_exists( 'is_login' ) && is_login() ) {
		$noindex = true;
	}

	// phpcs:ignore WordPress.Security.NonceVerification.Recommended
	if ( ! $noindex && ! empty( $_GET['redirect_to'] ) ) {
		$noindex = true;
	}

	// phpcs:ignore WordPress.Security.NonceVerification.Recommended
	if ( ! $noindex && ( isset( $_GET['loggedout'] ) || isset( $_GET['reauth'] ) || isset( $_GET['action'] ) ) ) {
		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( in_array( $action, array( 'logout', 'lostpassword', 'rp', 'resetpass', 'register' ), true ) || isset( $_GET['loggedout'] ) || isset( $_GET['reauth'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			$noindex = true;
		}
	}

	$uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	if ( ! $noindex && preg_match( '#/(wp-login|wp-register|wp-signup)\.php#i', $uri ) ) {
		$noindex = true;
	}

	if ( ! $noindex && is_category() ) {
		$term = get_queried_object();
		if ( $term instanceof WP_Term ) {
			$closed = array( 'uncategorized', 'non-classe', 'archives-jonction-online' );
			if ( in_array( $term->slug, $closed, true ) ) {
				$noindex = true;
			}
		}
	}

	if ( $noindex ) {
		$robots['noindex']  = true;
		$robots['nofollow'] = true;
	}

	return $robots;
}
add_filter( 'wp_robots', 'tictachebdo_noindex_system_pages' );

/**
 * X-Robots-Tag de secours pour Uncategorized / catégories fermées.
 */
function tictachebdo_closed_category_x_robots_header() {
	if ( is_admin() || wp_doing_ajax() || headers_sent() ) {
		return;
	}

	$uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	if ( preg_match( '#/category/(uncategorized|non-classe|archives-jonction-online)(/|\?|$)#i', $uri ) ) {
		header( 'X-Robots-Tag: noindex, nofollow', false );
	}
}
add_action( 'send_headers', 'tictachebdo_closed_category_x_robots_header', 1 );

/**
 * En-tête HTTP X-Robots-Tag de secours (pages auth / redirect_to).
 */
function tictachebdo_auth_pages_x_robots_header() {
	if ( is_admin() || wp_doing_ajax() ) {
		return;
	}

	$uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	$hit = false;

	if ( preg_match( '#/(inscription|connexion|mon-compte|rediger|statistiques|selection-numero|proposer-une-correction)(/|\?|$)#i', $uri ) ) {
		$hit = true;
	}
	if ( preg_match( '#/(wp-login|wp-register|wp-signup)\.php#i', $uri ) ) {
		$hit = true;
	}
	if ( preg_match( '#[?&](redirect_to|loggedout|reauth)=#i', $uri ) ) {
		$hit = true;
	}

	if ( $hit && ! headers_sent() ) {
		header( 'X-Robots-Tag: noindex, nofollow', false );
	}
}
add_action( 'send_headers', 'tictachebdo_auth_pages_x_robots_header', 1 );

/**
 * Liens pages légales pour le pied de page.
 *
 * @return array<int, array{label:string,url:string}>
 */
function tictachebdo_legal_page_links() {
	$links = array();

	if ( function_exists( 'tictachebdo_footer_about_links' ) ) {
		foreach ( tictachebdo_footer_about_links() as $item ) {
			if ( 'rss' === $item['slug'] ) {
				continue;
			}
			$links[] = array(
				'label' => $item['label'],
				'url'   => tictachebdo_institutional_page_url( $item['slug'] ),
			);
		}
	}

	return $links;
}

/**
 * Meta description par page institutionnelle (repli SiteSEO).
 */
function tictachebdo_institutional_page_meta_description() {
	if ( ! is_page() || tictachebdo_is_technical_request() ) {
		return;
	}

	$slug = get_post_field( 'post_name', get_queried_object_id() );
	$map  = array(
		'a-propos'                     => 'TIC-TAC HEBDO : média indépendant édité par STICK RDC SARLU. Mission, ligne éditoriale, valeurs et vision — information juste en RDC.',
		'equipe'                       => 'Équipe TIC-TAC HEBDO : rédaction et contributeurs à Goma. Signatures, pages auteur et contacts de la rédaction.',
		'contact'                      => 'Contactez la rédaction TIC-TAC HEBDO à Goma : contributions, signalements, droit de réponse et partenariats.',
		'politique-de-confidentialite' => 'Politique de confidentialité TIC-TAC HEBDO : collecte, utilisation et protection de vos données sur tictachebdo.cd.',
		'conditions-utilisation'       => 'Conditions d\'utilisation de tictachebdo.cd : propriété intellectuelle, usage autorisé et responsabilité éditoriale.',
		'politique-cookies'            => 'Politique cookies TIC-TAC HEBDO : cookies essentiels, analytiques, AdSense et gestion de vos préférences.',
		'mentions-legales'             => 'Mentions légales TIC-TAC HEBDO : STICK RDC SARLU, directeur de publication, hébergement StableServer.',
		'politique-editoriale'         => 'Politique éditoriale TIC-TAC HEBDO : déontologie, vérification des faits, droit de réponse et indépendance.',
		'charte-de-correction'         => 'Charte de correction TIC-TAC HEBDO : signalement d\'erreurs, procédure et publication des rectifications.',
		'methode-verification'         => 'Méthode de vérification TIC-TAC HEBDO : recoupement des sources, documents officiels et contextualisation.',
		'publicite'                    => 'Publicité et partenariats TIC-TAC HEBDO : formats, contenus sponsorisés et contact commercial.',
	);

	if ( ! isset( $map[ $slug ] ) ) {
		return;
	}

	echo '<meta name="description" content="' . esc_attr( $map[ $slug ] ) . '" />' . "\n";
}
add_action( 'wp_head', 'tictachebdo_institutional_page_meta_description', 2 );

/**
 * Image Open Graph par défaut (partage WhatsApp / Facebook de l’accueil).
 *
 * @return string URL absolue ou chaîne vide.
 */
function tictachebdo_default_og_image_url() {
	$candidates = array(
		content_url( 'uploads/2026/07/og-tictachebdo-home.png' ),
		get_stylesheet_directory_uri() . '/assets/og-tictachebdo-home.png',
		get_stylesheet_directory_uri() . '/assets/logo-tictachebdo.png',
	);

	foreach ( $candidates as $url ) {
		if ( ! $url ) {
			continue;
		}

		$path = str_replace( content_url(), WP_CONTENT_DIR, $url );
		if ( file_exists( $path ) ) {
			return esc_url( $url );
		}
	}

	return '';
}

/**
 * Balises og:image / twitter:image sur l’accueil si SiteSEO n’en fournit pas.
 */
function tictachebdo_front_page_social_image_meta() {
	if ( ! is_front_page() || is_paged() || tictachebdo_is_technical_request() ) {
		return;
	}

	$image_url = tictachebdo_default_og_image_url();
	if ( ! $image_url ) {
		return;
	}

	$width  = 1200;
	$height = 630;
	$path   = str_replace( content_url(), WP_CONTENT_DIR, $image_url );
	if ( file_exists( $path ) ) {
		$size = @getimagesize( $path );
		if ( is_array( $size ) ) {
			$width  = (int) $size[0];
			$height = (int) $size[1];
		}
	}

	echo '<meta property="og:image" content="' . esc_url( $image_url ) . '" />' . "\n";
	echo '<meta property="og:image:width" content="' . esc_attr( (string) $width ) . '" />' . "\n";
	echo '<meta property="og:image:height" content="' . esc_attr( (string) $height ) . '" />' . "\n";
	if ( is_ssl() ) {
		echo '<meta property="og:secure_url" content="' . esc_url( $image_url ) . '" />' . "\n";
	}
	echo '<meta name="twitter:image" content="' . esc_url( $image_url ) . '" />' . "\n";
}
add_action( 'wp_head', 'tictachebdo_front_page_social_image_meta', 0 );

/** Taille max recommandée pour og:image WhatsApp (octets). */
define( 'TICTACHEBDO_OG_JPEG_MAX_BYTES', 350 * 1024 );

/** Version du générateur OG — invalide les anciennes vignettes (v6 = letterbox, image entière). */
define( 'TICTACHEBDO_OG_JPEG_VERSION', 6 );

/**
 * Données JPEG social déjà généré pour une pièce jointe.
 *
 * @param int $thumb_id ID pièce jointe.
 * @return array{url:string,width:int,height:int,bytes:int}|null
 */
function tictachebdo_get_cached_attachment_og_jpeg( $thumb_id ) {
	$cached = get_post_meta( (int) $thumb_id, '_tictachebdo_og_jpeg', true );
	if ( ! is_array( $cached ) || empty( $cached['file'] ) || empty( $cached['url'] ) ) {
		return null;
	}

	// Ancienne génération (trop petite / floue / crop centre) → forcer une nouvelle vignette.
	if ( (int) ( $cached['v'] ?? 0 ) < TICTACHEBDO_OG_JPEG_VERSION ) {
		return null;
	}

	$uploads = wp_get_upload_dir();
	$path    = trailingslashit( $uploads['basedir'] ) . ltrim( (string) $cached['file'], '/\\' );
	if ( ! file_exists( $path ) ) {
		return null;
	}

	$bytes = (int) filesize( $path );
	if ( $bytes <= 0 ) {
		return null;
	}

	// Refuser les vignettes trop étroites déjà en cache.
	if ( (int) ( $cached['width'] ?? 0 ) < 1000 || (int) ( $cached['height'] ?? 0 ) < 520 ) {
		return null;
	}

	return array(
		'url'    => (string) $cached['url'],
		'width'  => max( 1, (int) ( $cached['width'] ?? 1200 ) ),
		'height' => max( 1, (int) ( $cached['height'] ?? 630 ) ),
		'bytes'  => $bytes,
	);
}

/**
 * Fichier source pour générer la vignette OG (qualité lisible, jamais « medium »).
 *
 * @param int $thumb_id ID pièce jointe.
 * @return string Chemin absolu ou chaîne vide.
 */
function tictachebdo_get_attachment_og_source_file( $thumb_id ) {
	$thumb_id = (int) $thumb_id;
	$full     = get_attached_file( $thumb_id );
	if ( ! $full || ! file_exists( $full ) ) {
		return '';
	}

	$meta       = wp_get_attachment_metadata( $thumb_id );
	$basedir    = dirname( $full );
	$full_w     = (int) ( $meta['width'] ?? 0 );
	$full_bytes = (int) @filesize( $full );

	// Préférer un intermédiaire large seulement si l’original est vraiment énorme.
	$prefer_intermediate = ( $full_w > 4000 ) || ( $full_bytes > 5 * 1024 * 1024 );

	if ( $prefer_intermediate && ! empty( $meta['sizes'] ) && is_array( $meta['sizes'] ) ) {
		foreach ( array( 'large', 'medium_large', 'tth-featured', 'tth-og' ) as $size ) {
			if ( empty( $meta['sizes'][ $size ]['file'] ) ) {
				continue;
			}
			$w = (int) ( $meta['sizes'][ $size ]['width'] ?? 0 );
			if ( $w > 0 && $w < 900 ) {
				continue;
			}
			$candidate = trailingslashit( $basedir ) . $meta['sizes'][ $size ]['file'];
			if ( file_exists( $candidate ) ) {
				return $candidate;
			}
		}
	}

	return $full;
}

/**
 * Couleur de fond letterbox (aperçu Facebook / WhatsApp).
 *
 * @return array{0:int,1:int,2:int}
 */
function tictachebdo_og_letterbox_bg_rgb() {
	return array( 26, 26, 26 );
}

/**
 * Charge une image raster (GD) pour le letterbox OG.
 *
 * @param string $path Chemin absolu.
 * @return resource|\GdImage|null
 */
function tictachebdo_og_gd_load( $path ) {
	if ( ! function_exists( 'imagecreatetruecolor' ) || ! is_readable( $path ) ) {
		return null;
	}

	$info = @getimagesize( $path );
	if ( ! is_array( $info ) ) {
		return null;
	}

	$mime = isset( $info['mime'] ) ? (string) $info['mime'] : '';
	switch ( $mime ) {
		case 'image/jpeg':
			return @imagecreatefromjpeg( $path );
		case 'image/png':
			$im = @imagecreatefrompng( $path );
			if ( $im && function_exists( 'imagealphablending' ) ) {
				imagealphablending( $im, true );
			}
			return $im;
		case 'image/webp':
			return function_exists( 'imagecreatefromwebp' ) ? @imagecreatefromwebp( $path ) : null;
		case 'image/gif':
			return @imagecreatefromgif( $path );
		default:
			return null;
	}
}

/**
 * Détruit une ressource GD (PHP 8+ / legacy).
 *
 * @param resource|\GdImage $image Image GD.
 */
function tictachebdo_og_gd_destroy( $image ) {
	if ( ! $image ) {
		return;
	}
	// imagedestroy accepte resource (PHP 7) et GdImage (PHP 8+) — destroy_gd_image n’existe qu’en PHP 8.4+.
	if ( function_exists( 'imagedestroy' ) ) {
		@imagedestroy( $image );
	}
}

/**
 * Cadre 1200×630 : image entière visible (letterbox, sans rognage).
 *
 * @param string $source_path Source.
 * @param string $dest_path   Destination JPEG.
 * @param int    $dest_w      Largeur canvas.
 * @param int    $dest_h      Hauteur canvas.
 * @param int    $quality     Qualité JPEG.
 * @return bool
 */
function tictachebdo_og_gd_letterbox_file( $source_path, $dest_path, $dest_w = 1200, $dest_h = 630, $quality = 85 ) {
	$src = tictachebdo_og_gd_load( $source_path );
	if ( ! $src ) {
		return false;
	}

	$src_w = imagesx( $src );
	$src_h = imagesy( $src );
	if ( $src_w <= 0 || $src_h <= 0 ) {
		tictachebdo_og_gd_destroy( $src );
		return false;
	}

	$scale  = min( $dest_w / $src_w, $dest_h / $src_h );
	$new_w  = max( 1, (int) round( $src_w * $scale ) );
	$new_h  = max( 1, (int) round( $src_h * $scale ) );

	$scaled = imagecreatetruecolor( $new_w, $new_h );
	if ( ! $scaled ) {
		tictachebdo_og_gd_destroy( $src );
		return false;
	}

	imagecopyresampled( $scaled, $src, 0, 0, 0, 0, $new_w, $new_h, $src_w, $src_h );

	$canvas = imagecreatetruecolor( $dest_w, $dest_h );
	if ( ! $canvas ) {
		tictachebdo_og_gd_destroy( $scaled );
		tictachebdo_og_gd_destroy( $src );
		return false;
	}

	list( $r, $g, $b ) = tictachebdo_og_letterbox_bg_rgb();
	$bg = imagecolorallocate( $canvas, $r, $g, $b );
	imagefilledrectangle( $canvas, 0, 0, $dest_w, $dest_h, $bg );

	$x = (int) floor( ( $dest_w - $new_w ) / 2 );
	$y = (int) floor( ( $dest_h - $new_h ) / 2 );
	imagecopy( $canvas, $scaled, $x, $y, 0, 0, $new_w, $new_h );

	$quality = max( 50, min( 95, (int) $quality ) );
	$ok      = imagejpeg( $canvas, $dest_path, $quality );

	tictachebdo_og_gd_destroy( $canvas );
	tictachebdo_og_gd_destroy( $scaled );
	tictachebdo_og_gd_destroy( $src );

	return $ok && file_exists( $dest_path ) && filesize( $dest_path ) > 0;
}

/**
 * Autorise l’agrandissement temporaire pour les vignettes OG WhatsApp.
 *
 * @param array|null $payload Dims WP.
 * @param int        $orig_w  Largeur source.
 * @param int        $orig_h  Hauteur source.
 * @param int        $dest_w  Largeur cible.
 * @param int        $dest_h  Hauteur cible.
 * @param bool|array $crop    Crop.
 * @return array|null
 */
function tictachebdo_og_allow_upscale_dimensions( $payload, $orig_w, $orig_h, $dest_w, $dest_h, $crop ) {
	if ( empty( $GLOBALS['tth_og_allow_upscale'] ) ) {
		return $payload;
	}
	if ( $orig_w <= 0 || $orig_h <= 0 || $dest_w <= 0 || $dest_h <= 0 ) {
		return $payload;
	}
	return array( 0, 0, 0, 0, (int) $dest_w, (int) $dest_h, (int) $orig_w, (int) $orig_h );
}
add_filter( 'image_resize_dimensions', 'tictachebdo_og_allow_upscale_dimensions', 10, 6 );

/**
 * Repli WP_Image_Editor si GD letterbox indisponible (fit centré, sans zoom agressif).
 *
 * @param WP_Image_Editor $editor Éditeur d’image.
 * @return true|\WP_Error
 */
function tictachebdo_og_editor_make_preview( $editor ) {
	$size = $editor->get_size();
	if ( empty( $size['width'] ) || empty( $size['height'] ) ) {
		return new WP_Error( 'tth_og_size', 'Invalid image size' );
	}

	$src_w = (int) $size['width'];
	$src_h = (int) $size['height'];
	$scale = min( 1200 / max( 1, $src_w ), 630 / max( 1, $src_h ) );
	$new_w = max( 1, (int) round( $src_w * $scale ) );
	$new_h = max( 1, (int) round( $src_h * $scale ) );

	$GLOBALS['tth_og_allow_upscale'] = true;
	$resized = $editor->resize( $new_w, $new_h, false );
	$GLOBALS['tth_og_allow_upscale'] = false;

	if ( is_wp_error( $resized ) ) {
		return $resized;
	}

	if ( ! function_exists( 'wp_tempnam' ) ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
	}

	$tmp = wp_tempnam( 'tth-og-fit' );
	if ( ! $tmp ) {
		return new WP_Error( 'tth_og_tmp', 'Temp file failed' );
	}

	$saved = $editor->save( $tmp );
	if ( is_wp_error( $saved ) || empty( $saved['path'] ) || ! file_exists( $saved['path'] ) ) {
		@unlink( $tmp );
		return is_wp_error( $saved ) ? $saved : new WP_Error( 'tth_og_save', 'Save failed' );
	}

	$letterboxed = wp_tempnam( 'tth-og-lb' );
	if ( ! $letterboxed ) {
		@unlink( $saved['path'] );
		return new WP_Error( 'tth_og_tmp', 'Temp letterbox failed' );
	}

	if ( ! tictachebdo_og_gd_letterbox_file( $saved['path'], $letterboxed, 1200, 630, 85 ) ) {
		@unlink( $saved['path'] );
		@unlink( $letterboxed );
		return new WP_Error( 'tth_og_letterbox', 'Letterbox failed' );
	}

	@unlink( $saved['path'] );
	$new_editor = wp_get_image_editor( $letterboxed );
	if ( is_wp_error( $new_editor ) ) {
		@unlink( $letterboxed );
		return $new_editor;
	}

	return $new_editor;
}

/**
 * Crée / régénère un JPEG 1200×630 lisible pour WhatsApp.
 *
 * @param int $thumb_id ID pièce jointe.
 * @return array{url:string,width:int,height:int,bytes:int}|null
 */
function tictachebdo_ensure_attachment_og_jpeg( $thumb_id ) {
	$thumb_id = (int) $thumb_id;
	if ( $thumb_id <= 0 ) {
		return null;
	}

	$cached = tictachebdo_get_cached_attachment_og_jpeg( $thumb_id );
	if ( $cached ) {
		return $cached;
	}

	$file = tictachebdo_get_attachment_og_source_file( $thumb_id );
	if ( '' === $file || ! file_exists( $file ) ) {
		return null;
	}

	if ( ! function_exists( 'wp_get_image_editor' ) ) {
		require_once ABSPATH . 'wp-admin/includes/image.php';
	}

	$uploads  = wp_get_upload_dir();
	$attached = get_attached_file( $thumb_id );
	$dir      = $attached ? dirname( $attached ) : dirname( $file );
	$filename = pathinfo( $attached ? $attached : $file, PATHINFO_FILENAME ) . '-tth-og-v' . TICTACHEBDO_OG_JPEG_VERSION . '.jpg';
	$filename = sanitize_file_name( $filename );
	$dest     = trailingslashit( $dir ) . $filename;

	$best_path   = '';
	$best_bytes  = PHP_INT_MAX;
	$best_width  = 1200;
	$best_height = 630;

	// Letterbox GD : image entière dans 1200×630 (pas de rognage Facebook/WhatsApp).
	foreach ( array( 85, 78, 72, 65 ) as $quality ) {
		if ( ! tictachebdo_og_gd_letterbox_file( $file, $dest, 1200, 630, $quality ) ) {
			continue;
		}

		$bytes = (int) filesize( $dest );
		if ( $bytes > 0 && $bytes < $best_bytes ) {
			$best_path   = $dest;
			$best_bytes  = $bytes;
			$best_width  = 1200;
			$best_height = 630;
		}

		if ( $bytes > 0 && $bytes <= TICTACHEBDO_OG_JPEG_MAX_BYTES ) {
			break;
		}
	}

	if ( '' === $best_path ) {
		if ( ! function_exists( 'wp_get_image_editor' ) ) {
			require_once ABSPATH . 'wp-admin/includes/image.php';
		}

		$editor = wp_get_image_editor( $file );
		if ( is_wp_error( $editor ) ) {
			return null;
		}

		$made = tictachebdo_og_editor_make_preview( $editor );
		if ( is_wp_error( $made ) ) {
			return null;
		}
		if ( $made instanceof WP_Image_Editor ) {
			$editor = $made;
		}

		foreach ( array( 85, 78, 72, 65 ) as $quality ) {
			$editor->set_quality( $quality );
			$saved = $editor->save( $dest, 'image/jpeg' );
			if ( is_wp_error( $saved ) || empty( $saved['path'] ) || ! file_exists( $saved['path'] ) ) {
				continue;
			}

			$bytes = (int) filesize( $saved['path'] );
			if ( $bytes > 0 && $bytes < $best_bytes ) {
				$best_path   = $saved['path'];
				$best_bytes  = $bytes;
				$best_width  = max( 1, (int) ( $saved['width'] ?? 1200 ) );
				$best_height = max( 1, (int) ( $saved['height'] ?? 630 ) );
			}

			if ( $bytes > 0 && $bytes <= TICTACHEBDO_OG_JPEG_MAX_BYTES ) {
				break;
			}
		}
	}

	if ( '' === $best_path || $best_bytes <= 0 ) {
		return null;
	}

	$relative = ltrim( str_replace( '\\', '/', substr( $best_path, strlen( trailingslashit( $uploads['basedir'] ) ) ) ), '/' );
	$url      = trailingslashit( $uploads['baseurl'] ) . $relative;

	$payload = array(
		'file'   => $relative,
		'url'    => $url,
		'width'  => $best_width,
		'height' => $best_height,
		'bytes'  => $best_bytes,
		'v'      => TICTACHEBDO_OG_JPEG_VERSION,
	);
	update_post_meta( $thumb_id, '_tictachebdo_og_jpeg', $payload );

	return array(
		'url'    => $url,
		'width'  => $best_width,
		'height' => $best_height,
		'bytes'  => $best_bytes,
	);
}

/**
 * Données image Open Graph pour un article (vignette JPEG légère pour WhatsApp).
 *
 * @param int $post_id ID article.
 * @return array{url:string,width:int,height:int}
 */
function tictachebdo_get_post_social_image_data( $post_id ) {
	$post_id = (int) $post_id;
	$url     = '';
	$width   = 1200;
	$height  = 630;

	$thumb_id = (int) get_post_thumbnail_id( $post_id );
	if ( $thumb_id > 0 ) {
		$jpeg = tictachebdo_ensure_attachment_og_jpeg( $thumb_id );
		if ( $jpeg && ! empty( $jpeg['url'] ) ) {
			return array(
				'url'    => (string) $jpeg['url'],
				'width'  => $jpeg['width'],
				'height' => $jpeg['height'],
			);
		}

		// Repli strict : uniquement des vignettes WP (jamais full / large PNG panoramique).
		foreach ( array( 'tth-og', 'tth-featured', 'medium_large', 'medium' ) as $size ) {
			$src = function_exists( 'image_downsize' ) ? image_downsize( $thumb_id, $size ) : false;
			if ( ! $src ) {
				$src = wp_get_attachment_image_src( $thumb_id, $size );
			}
			if ( ! $src || empty( $src[0] ) ) {
				continue;
			}
			$candidate = (string) $src[0];
			// Refuser les originaux trop larges (WhatsApp échoue souvent).
			if ( (int) $src[1] > 1400 || (int) $src[2] > 900 ) {
				continue;
			}
			$url    = $candidate;
			$width  = max( 1, (int) $src[1] );
			$height = max( 1, (int) $src[2] );
			break;
		}
	}

	if ( '' === $url ) {
		$url = tictachebdo_default_og_image_url();
		if ( $url ) {
			$path = str_replace( content_url(), WP_CONTENT_DIR, $url );
			if ( file_exists( $path ) ) {
				$size = @getimagesize( $path );
				if ( is_array( $size ) ) {
					$width  = (int) $size[0];
					$height = (int) $size[1];
				}
			}
		}
	}

	if ( '' === $url ) {
		return array(
			'url'    => '',
			'width'  => 0,
			'height' => 0,
		);
	}

	return array(
		'url'    => $url,
		'width'  => $width,
		'height' => $height,
	);
}

/**
 * Affiche og:image / twitter:image sur les articles (priorité 0 — avant SiteSEO).
 * Utilise une vignette redimensionnée (~1200×630) pour que WhatsApp charge l’aperçu.
 */
function tictachebdo_single_social_image_meta() {
	if ( ! is_singular( 'post' ) || tictachebdo_is_technical_request() ) {
		return;
	}

	$post_id = get_queried_object_id();
	$data    = tictachebdo_get_post_social_image_data( $post_id );
	if ( '' === $data['url'] ) {
		return;
	}

	$alt = '';
	$thumb_id = (int) get_post_thumbnail_id( $post_id );
	if ( $thumb_id > 0 ) {
		$alt = trim( (string) get_post_meta( $thumb_id, '_wp_attachment_image_alt', true ) );
	}
	if ( '' === $alt ) {
		$alt = get_the_title( $post_id );
	}

	echo '<meta property="og:image" content="' . esc_url( $data['url'] ) . '" />' . "\n";
	echo '<meta property="og:image:type" content="image/jpeg" />' . "\n";
	echo '<meta property="og:image:width" content="' . esc_attr( (string) $data['width'] ) . '" />' . "\n";
	echo '<meta property="og:image:height" content="' . esc_attr( (string) $data['height'] ) . '" />' . "\n";
	if ( '' !== $alt ) {
		echo '<meta property="og:image:alt" content="' . esc_attr( $alt ) . '" />' . "\n";
	}
	if ( is_ssl() ) {
		echo '<meta property="og:image:secure_url" content="' . esc_url( $data['url'] ) . '" />' . "\n";
	}
	echo '<meta name="twitter:image" content="' . esc_url( $data['url'] ) . '" />' . "\n";
	echo '<meta name="twitter:card" content="summary_large_image" />' . "\n";
}
add_action( 'wp_head', 'tictachebdo_single_social_image_meta', 0 );

/**
 * Remplace l’URL og:image SiteSEO à la lecture (sans écrire en base).
 *
 * @param mixed  $value     Valeur meta.
 * @param int    $object_id ID publication.
 * @param string $meta_key  Clé meta.
 * @param bool   $single    Lecture simple.
 * @return mixed
 */
function tictachebdo_filter_siteseo_social_image_meta( $value, $object_id, $meta_key, $single ) {
	static $in_filter = false;
	if ( $in_filter ) {
		return $value;
	}

	if ( ! in_array( $meta_key, array( '_siteseo_social_fb_img', '_siteseo_social_twitter_img' ), true ) ) {
		return $value;
	}

	if ( is_admin() && ! wp_doing_ajax() ) {
		return $value;
	}

	$post_id = (int) $object_id;
	if ( $post_id <= 0 || 'post' !== get_post_type( $post_id ) ) {
		return $value;
	}

	$in_filter = true;
	$data      = tictachebdo_get_post_social_image_data( $post_id );
	$in_filter = false;

	if ( '' === ( $data['url'] ?? '' ) ) {
		return $value;
	}

	return $single ? $data['url'] : array( $data['url'] );
}
add_filter( 'get_post_metadata', 'tictachebdo_filter_siteseo_social_image_meta', 20, 4 );

/**
 * Pas de cache LiteSpeed pour les robots d’aperçu (WhatsApp, Facebook…).
 */
function tictachebdo_nocache_for_social_crawlers() {
	if ( ! is_singular( 'post' ) ) {
		return;
	}

	$ua = isset( $_SERVER['HTTP_USER_AGENT'] ) ? (string) $_SERVER['HTTP_USER_AGENT'] : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	if ( ! preg_match( '/facebookexternalhit|WhatsApp|Twitterbot|LinkedInBot|TelegramBot|Slackbot|Discordbot/i', $ua ) ) {
		return;
	}

	if ( has_action( 'litespeed_control_set_nocache' ) ) {
		do_action( 'litespeed_control_set_nocache', 'social preview crawler' );
	}
}
add_action( 'template_redirect', 'tictachebdo_nocache_for_social_crawlers', 0 );

/**
 * Plafond srcset : évite de proposer les originaux panoramiques (> ~1280 px).
 *
 * @param int $max Largeur max.
 * @return int
 */
function tictachebdo_max_srcset_image_width( $max ) {
	return 1280;
}
add_filter( 'max_srcset_image_width', 'tictachebdo_max_srcset_image_width' );

/**
 * URL d’un asset favicon du thème enfant.
 *
 * @param string $filename Nom du fichier dans assets/.
 * @return string
 */
function tictachebdo_favicon_asset_url( $filename ) {
	return add_query_arg(
		'ver',
		TICTACHEBDO_VERSION,
		get_stylesheet_directory_uri() . '/assets/' . ltrim( $filename, '/' )
	);
}

/**
 * Favicon navigateur (onglet, favoris) — repli si Site Icon WP absent.
 */
function tictachebdo_site_favicon_tags() {
	if ( tictachebdo_is_technical_request() || has_site_icon() ) {
		return;
	}

	$dir = get_stylesheet_directory() . '/assets';
	if ( ! file_exists( $dir . '/favicon.ico' ) ) {
		return;
	}

	echo '<link rel="icon" href="' . esc_url( tictachebdo_favicon_asset_url( 'favicon.ico' ) ) . '" sizes="any" />' . "\n";
	echo '<link rel="icon" type="image/png" href="' . esc_url( tictachebdo_favicon_asset_url( 'favicon-16.png' ) ) . '" sizes="16x16" />' . "\n";
	echo '<link rel="icon" type="image/png" href="' . esc_url( tictachebdo_favicon_asset_url( 'favicon-32.png' ) ) . '" sizes="32x32" />' . "\n";
	echo '<link rel="icon" type="image/png" href="' . esc_url( tictachebdo_favicon_asset_url( 'favicon-192.png' ) ) . '" sizes="192x192" />' . "\n";
	echo '<link rel="apple-touch-icon" href="' . esc_url( tictachebdo_favicon_asset_url( 'apple-touch-icon.png' ) ) . '" />' . "\n";
}
add_action( 'wp_head', 'tictachebdo_site_favicon_tags', 1 );
