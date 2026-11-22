<?php
/**
 * Sitemap — exclusions pages techniques + sitemap éditions papier.
 *
 * @package Tictachebdo
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Slugs de pages à exclure du sitemap (outils / compte).
 *
 * @return string[]
 */
function tictachebdo_sitemap_excluded_page_slugs() {
	return array(
		'inscription',
		'connexion',
		'mon-compte',
		'rediger',
		'statistiques',
		'selection-numero',
		'proposer-une-correction',
	);
}

/**
 * Exclure « Non classé » du sitemap catégories SiteSEO.
 *
 * @param array<string, mixed> $args Arguments get_terms.
 * @return array<string, mixed>
 */
function tictachebdo_sitemap_exclude_default_category( $args ) {
	$tax = $args['taxonomy'] ?? array();
	if ( empty( $tax ) || ! in_array( 'category', (array) $tax, true ) ) {
		return $args;
	}

	$uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	if ( ! preg_match( '#-sitemap\d*\.xml|/sitemaps\.xml#i', $uri ) ) {
		return $args;
	}

	$default_id = (int) get_option( 'default_category' );
	if ( $default_id > 0 ) {
		$exclude         = (array) ( $args['exclude'] ?? array() );
		$args['exclude'] = array_values( array_unique( array_merge( $exclude, array( $default_id ) ) ) );
	}

	return $args;
}
add_filter( 'get_terms_args', 'tictachebdo_sitemap_exclude_default_category', 20 );

/**
 * Marque les pages techniques en noindex SiteSEO (retirées du sitemap XML).
 */
function tictachebdo_ensure_technical_pages_excluded_from_sitemap() {
	$flag = 'tictachebdo_sitemap_exclude_pages_v205';
	if ( get_option( $flag ) === TICTACHEBDO_VERSION ) {
		return;
	}

	foreach ( tictachebdo_sitemap_excluded_page_slugs() as $slug ) {
		$page = get_page_by_path( $slug );
		if ( ! $page instanceof WP_Post ) {
			continue;
		}
		// SiteSEO : « yes » = coché noindex → exclu du sitemap.
		update_post_meta( $page->ID, '_siteseo_robots_index', 'yes' );
		update_post_meta( $page->ID, '_siteseo_robots_follow', 'yes' );
	}

	update_option( $flag, TICTACHEBDO_VERSION, false );
}
add_action( 'init', 'tictachebdo_ensure_technical_pages_excluded_from_sitemap', 20 );

/**
 * Exclusion de secours — SiteSEO utilise get_posts() (meta + filtre résultats).
 *
 * @param WP_Post[] $posts  Résultats.
 * @param WP_Query  $query Requête.
 * @return WP_Post[]
 */
function tictachebdo_sitemap_filter_technical_page_results( $posts, $query ) {
	$uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	if ( ! preg_match( '#/page-sitemap\d*\.xml#i', $uri ) ) {
		return $posts;
	}

	$slugs = tictachebdo_sitemap_excluded_page_slugs();
	$out   = array();
	foreach ( (array) $posts as $post ) {
		if ( $post instanceof WP_Post && in_array( $post->post_name, $slugs, true ) ) {
			continue;
		}
		$out[] = $post;
	}

	return $out;
}
add_filter( 'posts_results', 'tictachebdo_sitemap_filter_technical_page_results', 10, 2 );

/**
 * Une édition est éligible au sitemap si elle a une synthèse et un lecteur (pages).
 *
 * @param string $number Numéro d’édition.
 * @return bool
 */
function tictachebdo_magazine_edition_is_sitemap_eligible( $number ) {
	if ( ! function_exists( 'tictachebdo_get_magazine_edition' ) ) {
		return false;
	}

	$edition = tictachebdo_get_magazine_edition( $number );
	if ( ! $edition ) {
		return false;
	}

	$summary = function_exists( 'tictachebdo_magazine_edition_summary' )
		? trim( (string) tictachebdo_magazine_edition_summary( $number ) )
		: trim( (string) ( $edition['summary'] ?? '' ) );

	if ( '' === $summary ) {
		return false;
	}

	$pages = function_exists( 'tictachebdo_magazine_edition_page_urls' )
		? tictachebdo_magazine_edition_page_urls( $number )
		: array();

	return ! empty( $pages );
}

/**
 * Sert magazine-editions-sitemap.xml (éditions individuelles).
 */
function tictachebdo_serve_magazine_editions_sitemap() {
	if ( is_admin() || wp_doing_ajax() ) {
		return;
	}

	$uri  = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	$path = (string) wp_parse_url( $uri, PHP_URL_PATH );
	if ( ! preg_match( '#/magazine-editions-sitemap\.xml/?$#i', $path ) ) {
		return;
	}

	if ( ! function_exists( 'tictachebdo_get_magazine_editions' ) ) {
		status_header( 404 );
		exit;
	}

	$editions = tictachebdo_get_magazine_editions();
	$urls     = array();

	foreach ( $editions as $number => $edition ) {
		$number = (string) $number;
		if ( ! tictachebdo_magazine_edition_is_sitemap_eligible( $number ) ) {
			continue;
		}

		$loc     = tictachebdo_magazine_edition_url( $number );
		$lastmod = '';
		if ( ! empty( $edition['date'] ) ) {
			$ts = strtotime( (string) $edition['date'] . ' 12:00:00' );
			if ( $ts ) {
				$lastmod = gmdate( 'c', $ts );
			}
		}

		$urls[] = array(
			'loc'     => $loc,
			'lastmod' => $lastmod,
		);
	}

	global $wp_query;
	if ( $wp_query instanceof WP_Query ) {
		$wp_query->is_404  = false;
		$wp_query->is_page = false;
	}
	status_header( 200 );
	nocache_headers();
	header( 'Content-Type: application/xml; charset=UTF-8' );
	header( 'X-Robots-Tag: noindex', true );
	header( 'Cache-Control: public, max-age=3600, must-revalidate' );

	echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
	echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
	foreach ( $urls as $row ) {
		echo "\t<url>\n";
		echo "\t\t<loc>" . esc_url( $row['loc'] ) . "</loc>\n";
		if ( ! empty( $row['lastmod'] ) ) {
			echo "\t\t<lastmod>" . esc_html( $row['lastmod'] ) . "</lastmod>\n";
		}
		echo "\t\t<changefreq>monthly</changefreq>\n";
		echo "\t\t<priority>0.7</priority>\n";
		echo "\t</url>\n";
	}
	echo '</urlset>';
	exit;
}
// Priorité -1 : avant SiteSEO (template_redirect 0) qui exit sur les autres sitemaps.
add_action( 'template_redirect', 'tictachebdo_serve_magazine_editions_sitemap', -1 );

/**
 * Category-sitemap maison — exclut Uncategorized / archives-jonction, évite le handler SiteSEO.
 */
function tictachebdo_serve_category_sitemap() {
	if ( is_admin() || wp_doing_ajax() ) {
		return;
	}

	$uri  = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	$path = (string) wp_parse_url( $uri, PHP_URL_PATH );
	if ( ! preg_match( '#/category-sitemap\d*\.xml/?$#i', $path ) ) {
		return;
	}

	global $wpdb;
	$terms = $wpdb->get_results( // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->prepare(
			"SELECT t.*, tt.*
			FROM {$wpdb->terms} t
			INNER JOIN {$wpdb->term_taxonomy} tt ON t.term_id = tt.term_id
			LEFT JOIN {$wpdb->termmeta} tm ON (t.term_id = tm.term_id AND tm.meta_key = '_siteseo_robots_index')
			WHERE tt.taxonomy = %s
			AND (tm.meta_value IS NULL OR tm.meta_value = '' OR tm.meta_value = '0')
			ORDER BY t.term_id DESC
			LIMIT 2000",
			'category'
		)
	);

	$closed = function_exists( 'tictachebdo_sitemap_excluded_category_slugs' )
		? tictachebdo_sitemap_excluded_category_slugs()
		: array( 'uncategorized', 'non-classe', 'archives-jonction-online' );

	global $wp_query;
	if ( $wp_query instanceof WP_Query ) {
		$wp_query->is_404  = false;
		$wp_query->is_page = false;
	}
	status_header( 200 );
	nocache_headers();
	header( 'Content-Type: application/xml; charset=UTF-8' );
	header( 'X-Robots-Tag: noindex', true );
	header( 'Cache-Control: public, max-age=3600, must-revalidate' );

	echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
	echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
	foreach ( (array) $terms as $term ) {
		if ( in_array( $term->slug, $closed, true ) ) {
			continue;
		}
		$link = get_term_link( (int) $term->term_id, 'category' );
		if ( is_wp_error( $link ) ) {
			continue;
		}
		echo "\t<url>\n";
		echo "\t\t<loc>" . esc_url( $link ) . "</loc>\n";
		echo "\t</url>\n";
	}
	echo '</urlset>';
	exit;
}
add_action( 'template_redirect', 'tictachebdo_serve_category_sitemap', -2 );

/**
 * Mémoire / délai pour les sitemaps SiteSEO (évite HTTP 500 intermittents).
 */
function tictachebdo_prepare_sitemap_request() {
	if ( is_admin() || wp_doing_ajax() ) {
		return;
	}

	$uri  = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	$path = (string) wp_parse_url( $uri, PHP_URL_PATH );

	if ( preg_match( '#/sitemap\.xml/?$#i', $path ) ) {
		wp_safe_redirect( home_url( '/sitemaps.xml' ), 301 );
		exit;
	}

	if ( ! preg_match( '#/(sitemaps?\.xml|news-sitemap\.xml|[a-z0-9-]+-sitemap\d*\.xml)/?$#i', $path ) ) {
		return;
	}

	if ( function_exists( 'wp_raise_memory_limit' ) ) {
		wp_raise_memory_limit( 'admin' );
	}
	if ( function_exists( 'set_time_limit' ) ) {
		@set_time_limit( 120 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
	}
	if ( ! headers_sent() ) {
		header( 'X-LiteSpeed-Cache-Control: no-cache' );
	}
}
add_action( 'init', 'tictachebdo_prepare_sitemap_request', 0 );

/**
 * Injecte les sitemaps maison dans l’index SiteSEO /sitemaps.xml (un seul tampon).
 *
 * @param string $buffer XML.
 * @return string
 */
function tictachebdo_inject_custom_sitemaps_into_index( $buffer ) {
	if ( ! is_string( $buffer ) || false === strpos( $buffer, '<sitemapindex' ) ) {
		return $buffer;
	}

	$extras = array(
		'magazine-editions-sitemap.xml',
		'dossiers-sitemap.xml',
		'glossaire-sitemap.xml',
	);

	$lastmod = gmdate( 'c' );
	$inject  = '';
	foreach ( $extras as $file ) {
		if ( false !== strpos( $buffer, $file ) ) {
			continue;
		}
		$inject .= "<sitemap>\n\t\t\t\t\t\t\t<loc>" . esc_url( home_url( '/' . $file ) ) . "</loc>\n\t\t\t\t\t\t\t<lastmod>{$lastmod}</lastmod>\n\t\t\t\t\t\t</sitemap>";
	}

	if ( '' === $inject ) {
		return $buffer;
	}

	return str_replace( '</sitemapindex>', $inject . '</sitemapindex>', $buffer );
}

/**
 * Buffer unique sur l’index sitemap SiteSEO.
 */
function tictachebdo_maybe_buffer_sitemap_index() {
	if ( is_admin() || wp_doing_ajax() ) {
		return;
	}

	$uri  = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	$path = (string) wp_parse_url( $uri, PHP_URL_PATH );
	if ( ! preg_match( '#/sitemaps\.xml/?$#i', $path ) ) {
		return;
	}

	ob_start( 'tictachebdo_inject_custom_sitemaps_into_index' );
}
add_action( 'template_redirect', 'tictachebdo_maybe_buffer_sitemap_index', -1 );

/**
 * En-têtes cache courts sur les sitemaps (Google re-lit plus souvent).
 */
function tictachebdo_sitemap_cache_headers() {
	$uri  = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	$path = (string) wp_parse_url( $uri, PHP_URL_PATH );
	if ( ! preg_match( '#/(sitemaps?\.xml|[a-z0-9-]+-sitemap\d*\.xml)/?$#i', $path ) ) {
		return;
	}

	header( 'Cache-Control: public, max-age=3600, must-revalidate' );
}
add_action( 'send_headers', 'tictachebdo_sitemap_cache_headers', 5 );



/**
 * Catégories fermées hors category-sitemap (SiteSEO lit _siteseo_robots_index).
 */
function tictachebdo_sitemap_excluded_category_slugs() {
	return array( 'uncategorized', 'non-classe', 'archives-jonction-online' );
}

function tictachebdo_ensure_closed_categories_excluded_from_sitemap() {
	$flag = 'tictachebdo_sitemap_exclude_cats_v20261122';
	if ( get_option( $flag ) === '1' ) {
		return;
	}
	$ids = array();
	$default_id = (int) get_option( 'default_category' );
	if ( $default_id > 0 ) {
		$ids[] = $default_id;
	}
	foreach ( tictachebdo_sitemap_excluded_category_slugs() as $slug ) {
		$term = get_term_by( 'slug', $slug, 'category' );
		if ( $term instanceof WP_Term ) {
			$ids[] = (int) $term->term_id;
		}
	}
	foreach ( array_unique( $ids ) as $term_id ) {
		update_term_meta( $term_id, '_siteseo_robots_index', 'yes' );
		update_term_meta( $term_id, '_siteseo_robots_follow', 'yes' );
	}
	update_option( $flag, '1', false );
}
add_action( 'init', 'tictachebdo_ensure_closed_categories_excluded_from_sitemap', 21 );

/**
 * Étend l’exclusion get_terms aux slugs fermés (en plus de default_category).
 *
 * @param array<string,mixed> $args Args.
 * @return array<string,mixed>
 */
function tictachebdo_sitemap_exclude_closed_category_slugs( $args ) {
	$tax = $args['taxonomy'] ?? array();
	if ( empty( $tax ) || ! in_array( 'category', (array) $tax, true ) ) {
		return $args;
	}
	$uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	if ( ! preg_match( '#-sitemap\d*\.xml|/sitemaps\.xml#i', $uri ) ) {
		return $args;
	}
	$exclude = (array) ( $args['exclude'] ?? array() );
	foreach ( tictachebdo_sitemap_excluded_category_slugs() as $slug ) {
		$term = get_term_by( 'slug', $slug, 'category' );
		if ( $term instanceof WP_Term ) {
			$exclude[] = (int) $term->term_id;
		}
	}
	$args['exclude'] = array_values( array_unique( array_filter( $exclude ) ) );
	return $args;
}
add_filter( 'get_terms_args', 'tictachebdo_sitemap_exclude_closed_category_slugs', 21 );
