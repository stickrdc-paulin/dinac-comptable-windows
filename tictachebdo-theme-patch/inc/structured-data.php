<?php
/**
 * Données structurées JSON-LD (complément SiteSEO).
 *
 * @package Tictachebdo
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Nom unique du média (Google News / Search).
 *
 * @return string
 */
function tictachebdo_brand_name() {
	return 'TIC-TAC HEBDO';
}

/**
 * URL du logo éditorial (pas l’image OG 1200×630).
 *
 * @return string
 */
function tictachebdo_publisher_logo_url() {
	$custom = (int) get_theme_mod( 'custom_logo' );
	if ( $custom > 0 ) {
		$url = wp_get_attachment_image_url( $custom, 'full' );
		if ( $url ) {
			return $url;
		}
	}

	if ( function_exists( 'tictachebdo_logo_url' ) ) {
		return strtok( tictachebdo_logo_url(), '?' );
	}

	return get_stylesheet_directory_uri() . '/assets/logo-tictachebdo.png';
}

/**
 * Byline de rédaction (pas un journaliste nommé).
 *
 * @param string $name Nom affiché.
 * @return bool
 */
function tictachebdo_is_desk_byline( $name ) {
	$n = strtolower( trim( wp_strip_all_tags( (string) $name ) ) );
	if ( '' === $n || 'redaf' === $n ) {
		return true;
	}

	$desk = array(
		'rédaction',
		'redaction',
		'tic-tac hebdo',
		'rédaction tic-tac hebdo',
		'redaction tic-tac hebdo',
	);

	return in_array( $n, $desk, true );
}

/**
 * Auteur JSON-LD : Personne si byline nominative, sinon l’organisation.
 *
 * @param string $name    Nom affiché.
 * @param int    $user_id ID utilisateur WP.
 * @param string $org_id  @id organisation.
 * @return array<string,mixed>
 */
function tictachebdo_json_ld_author_node( $name, $user_id, $org_id ) {
	if ( tictachebdo_is_desk_byline( $name ) ) {
		return array(
			'@type'    => 'Person',
			'name'     => 'Rédaction TIC-TAC HEBDO',
			'worksFor' => array( '@id' => $org_id ),
		);
	}

	$node = array(
		'@type'    => 'Person',
		'name'     => $name,
		'worksFor' => array( '@id' => $org_id ),
	);

	if ( $user_id > 0 && function_exists( 'tictachebdo_editorial_user_profile_url' ) ) {
		$url = tictachebdo_editorial_user_profile_url( $user_id );
		if ( $url ) {
			$node['url'] = $url;
		}
	}

	return $node;
}

/**
 * Schéma Organization / NewsMediaOrganization sur toutes les pages publiques.
 */
function tictachebdo_output_structured_data() {
	if ( is_admin() || tictachebdo_is_technical_request() ) {
		return;
	}

	$home    = home_url( '/' );
	$logo    = tictachebdo_publisher_logo_url();
	$graph   = array();
	$org_id  = $home . '#organization';
	$brand   = tictachebdo_brand_name();

	$organization = array(
		'@type'       => array( 'NewsMediaOrganization', 'Organization' ),
		'@id'         => $org_id,
		'name'        => $brand,
		'legalName'   => 'STICK RDC SARLU',
		'url'         => $home,
		'description' => tictachebdo_front_page_seo_description(),
		'email'       => tictachebdo_contact_email(),
		'foundingLocation' => array(
			'@type'   => 'Place',
			'name'    => 'Goma, Nord-Kivu, RDC',
			'address' => array(
				'@type'           => 'PostalAddress',
				'addressLocality' => 'Goma',
				'addressRegion'   => 'Nord-Kivu',
				'addressCountry'  => 'CD',
			),
		),
		'areaServed' => array(
			array(
				'@type' => 'AdministrativeArea',
				'name'  => 'Nord-Kivu',
			),
			array(
				'@type' => 'City',
				'name'  => 'Goma',
			),
			array(
				'@type' => 'Country',
				'name'  => 'République démocratique du Congo',
			),
		),
		'parentOrganization' => array(
			'@type' => 'Organization',
			'name'  => 'STICK RDC SARLU',
			'url'   => $home . 'mentions-legales/',
		),
		'founder' => array(
			'@type' => 'Person',
			'name'  => 'Paulin Kibando Sengi',
		),
		'publishingPrinciples'  => home_url( '/politique-editoriale/' ),
		'masthead'              => home_url( '/equipe/' ),
		'ethicsPolicy'          => home_url( '/politique-editoriale/' ),
		'correctionsPolicy'     => home_url( '/charte-de-correction/' ),
		'ownershipFundingInfo'  => home_url( '/mentions-legales/' ),
		'actionableFeedbackPolicy' => home_url( '/contact/' ),
		'sameAs' => array_filter( array( tictachebdo_facebook_url() ) ),
	);

	if ( $logo ) {
		$organization['logo'] = array(
			'@type' => 'ImageObject',
			'url'   => $logo,
		);
	}

	$graph[] = $organization;

	$graph[] = array(
		'@type'            => 'WebSite',
		'@id'              => $home . '#website',
		'url'              => $home,
		'name'             => $brand,
		'description'      => 'Au-delà des faits',
		'publisher'        => array( '@id' => $org_id ),
		'inLanguage'       => 'fr-CD',
		'potentialAction'  => array(
			'@type'       => 'SearchAction',
			'target'      => home_url( '/?s={search_term_string}' ),
			'query-input' => 'required name=search_term_string',
		),
	);

	if ( is_singular( 'post' ) ) {
		$post_id = get_queried_object_id();
		$graph[] = tictachebdo_article_json_ld( $post_id, $org_id );
	}

	if ( is_author() ) {
		$person = tictachebdo_author_archive_json_ld( $org_id );
		if ( ! empty( $person ) ) {
			$graph[] = $person;
		}
	}

	$breadcrumb = function_exists( 'tictachebdo_breadcrumb_json_ld' ) ? tictachebdo_breadcrumb_json_ld() : array();
	if ( ! empty( $breadcrumb ) ) {
		$graph[] = $breadcrumb;
	}

	$payload = array(
		'@context' => 'https://schema.org',
		'@graph'   => $graph,
	);

	echo '<script type="application/ld+json">' . wp_json_encode( $payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) . '</script>' . "\n";
}
add_action( 'wp_head', 'tictachebdo_output_structured_data', 99 );

/**
 * Article JSON-LD.
 *
 * @param int    $post_id Post ID.
 * @param string $org_id  @id organisation.
 * @return array<string,mixed>
 */
function tictachebdo_article_json_ld( $post_id, $org_id ) {
	$post = get_post( $post_id );
	if ( ! $post ) {
		return array();
	}

	$permalink   = get_permalink( $post_id );
	$author_id   = (int) get_post_field( 'post_author', $post_id );
	$author_name = function_exists( 'tictachebdo_display_author_name' )
		? tictachebdo_display_author_name( $post_id )
		: get_the_author_meta( 'display_name', $author_id );
	$authors     = array( tictachebdo_json_ld_author_node( $author_name, $author_id, $org_id ) );

	$publisher_id = function_exists( 'tictachebdo_get_article_publisher_id' )
		? tictachebdo_get_article_publisher_id( $post_id )
		: 0;
	$publisher_is_desk = $publisher_id > 0
		&& function_exists( 'tictachebdo_is_desk_user_id' )
		&& tictachebdo_is_desk_user_id( $publisher_id );
	if ( $publisher_id > 0 && $publisher_id !== $author_id && ! $publisher_is_desk && function_exists( 'tictachebdo_editorial_user_display_name' ) ) {
		$pub_name = tictachebdo_editorial_user_display_name( $publisher_id );
		if ( $pub_name && strcasecmp( $pub_name, $author_name ) !== 0 ) {
			$authors[] = tictachebdo_json_ld_author_node( $pub_name, $publisher_id, $org_id );
		}
	}

	$data = array(
		'@type'            => 'NewsArticle',
		'@id'              => $permalink . '#article',
		'headline'         => get_the_title( $post_id ),
		'datePublished'    => get_the_date( DATE_W3C, $post_id ),
		'dateModified'     => get_the_modified_date( DATE_W3C, $post_id ),
		'author'           => count( $authors ) === 1 ? $authors[0] : $authors,
		'publisher'        => array( '@id' => $org_id ),
		'isPartOf'         => array( '@id' => home_url( '/' ) . '#website' ),
		'mainEntityOfPage' => $permalink,
		'inLanguage'       => 'fr-CD',
		'isAccessibleForFree' => true,
		'copyrightHolder'  => array( '@id' => $org_id ),
	);

	$cats = get_the_category( $post_id );
	if ( ! empty( $cats ) && ! is_wp_error( $cats ) ) {
		$data['articleSection'] = $cats[0]->name;
	}

	$excerpt = has_excerpt( $post_id ) ? get_the_excerpt( $post_id ) : wp_trim_words( wp_strip_all_tags( $post->post_content ), 40 );
	if ( $excerpt ) {
		$data['description'] = wp_strip_all_tags( $excerpt );
	}

	if ( has_post_thumbnail( $post_id ) ) {
		if ( function_exists( 'tictachebdo_get_post_social_image_data' ) ) {
			$social = tictachebdo_get_post_social_image_data( $post_id );
			if ( ! empty( $social['url'] ) ) {
				$data['image'] = array(
					'@type'  => 'ImageObject',
					'url'    => $social['url'],
					'width'  => (int) $social['width'],
					'height' => (int) $social['height'],
				);
			}
		}
		if ( empty( $data['image'] ) ) {
			$data['image'] = wp_get_attachment_image_url( get_post_thumbnail_id( $post_id ), 'large' );
		}
	}

	return $data;
}

/**
 * Person JSON-LD sur l’archive auteur.
 *
 * @param string $org_id @id organisation.
 * @return array<string,mixed>
 */
function tictachebdo_author_archive_json_ld( $org_id ) {
	$user = function_exists( 'tictachebdo_get_author_archive_user' )
		? tictachebdo_get_author_archive_user()
		: get_queried_object();

	if ( ! $user instanceof WP_User ) {
		return array();
	}

	$name = function_exists( 'tictachebdo_normalize_editorial_user_label' )
		? tictachebdo_normalize_editorial_user_label( $user->display_name, $user->user_login )
		: $user->display_name;

	if ( tictachebdo_is_desk_byline( $name ) ) {
		return array( '@id' => $org_id );
	}

	$url  = get_author_posts_url( $user->ID );
	$node = array(
		'@type'    => 'Person',
		'@id'      => $url . '#person',
		'name'     => $name,
		'url'      => $url,
		'worksFor' => array( '@id' => $org_id ),
	);

	$bio = get_the_author_meta( 'description', $user->ID );
	if ( is_string( $bio ) && '' !== trim( $bio ) ) {
		$node['description'] = wp_strip_all_tags( $bio );
	}

	return $node;
}
