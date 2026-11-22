<?php
/**
 * Redirections du nettoyage tictachebdo.cd (22 nov. 2026 + second passage SEO).
 * Doublons vers l’URL gardée, rubrique vide vers le dossier Jonction,
 * slugs -2/-3 renommés vers la forme canonique.
 *
 * @package Tictachebdo
 */

$tth_uri  = (string) ( $_SERVER['REQUEST_URI'] ?? '' );
$tth_path = rtrim( (string) ( parse_url( $tth_uri, PHP_URL_PATH ) ?: '' ), '/' );
$tth_map  = array(
	'/2018/11/25/totalement-un-entrainement-pour-dauphin-noir-au-lieu-du-match-contre-renaissance-2' => '/2018/11/25/totalement-un-entrainement-pour-dauphin-noir-au-lieu-du-match-contre-renaissance/',
	'/2018/11/25/totalement-un-entrainement-pour-dauphin-noir-au-lieu-du-match-contre-renaissance-3' => '/2018/11/25/totalement-un-entrainement-pour-dauphin-noir-au-lieu-du-match-contre-renaissance/',
	'/2019/09/29/totalement-c1-caf-vclub-rejoint-mazembe-en-phase-de-groupes-2' => '/2019/09/29/totalement-c1-caf-vclub-rejoint-mazembe-en-phase-de-groupes/',
	'/2019/05/12/totalement-coupe-du-congo-est-les-qualifies-connus-2' => '/2019/05/12/totalement-coupe-du-congo-est-les-qualifies-connus/',
	'/2017/06/05/totalement-la-r-d-c-decroche-4-medailles-au-terme-de-la-premiere-epreuve-du-championnat-dafrique-de-karate-cameroun-2017' => '/2017/06/05/la-r-d-c-decroche-4-medailles-au-terme-de-la-premiere-epreuve-du-championnat-dafrique-de-karate-cameroun-2017/',
	'/2019/10/20/totalement-ligue-2-est-virunga-mont-bleu-les-attaques-sont-restees-muettes' => '/2019/10/20/ligue-2-est-virunga-mont-bleu-les-attaques-sont-restees-muettes/',
	'/2019/04/16/totalement-ligue-2-play-off-zone-est-virunga-battu-par-maika-mais-termine-leader-apres-lacte-1' => '/2019/04/16/ligue-2-play-off-zone-est-virunga-battu-par-maika-mais-termine-leader-apres-lacte-1/',
	'/2019/04/18/totalement-necrologie-un-ancien-dirigeant-du-d-c-virunga-rend-lame-2' => '/2019/04/18/totalement-necrologie-un-ancien-dirigeant-du-d-c-virunga-rend-lame/',
	'/2021/03/30/jonction-rdc-kinshasa-nest-pas-le-congo-2' => '/2021/03/28/jonction-rdc-kinshasa-nest-pas-le-congo/',
	'/2019/04/03/totalement-rdc-foot-linternationale-marlene-kasaj-une-redoutable-polyvalente-portrait-2' => '/2019/04/03/totalement-rdc-foot-linternationale-marlene-kasaj-une-redoutable-polyvalente-portrait/',
	'/2018/12/05/totalement-vodacom-l1-renaissance-passe-un-pire-apres-midi-sur-le-sol-de-dauphin-noir-2' => '/2018/12/05/totalement-vodacom-l1-renaissance-passe-un-pire-apres-midi-sur-le-sol-de-dauphin-noir/',
	'/2019/02/15/totalement-vodacom-l1-nyuki-sincline-a-domicile-devant-lupopo-2' => '/2019/02/15/totalement-vodacom-l1-nyuki-sincline-a-domicile-devant-lupopo/',
	'/2019/11/16/totalement-quels-maux-rongent-bukavu-dawa-le-coach-djuma-a-t-il-reellement-demissionne-les-reponses-2' => '/2019/11/16/totalement-quels-maux-rongent-bukavu-dawa-le-coach-djuma-a-t-il-reellement-demissionne-les-reponses/',
	'/2026/02/22/editorial-tictac-hebdo-003-fevrier-2026' => '/2026/02/07/editorial-tictac-hebdo-001-fevrier-2026/',
	'/2026/03/21/editorial-tictac-hebdo-006-mars-2026' => '/2026/03/08/editorial-tictac-hebdo-005-mars-2026/',
	'/category/archives-jonction-online' => '/dossier/jonction-online/',
	// Second passage SEO 22 nov. 2026 — slugs -2/-3 sans original : renommés.
	'/2020/07/17/jonction-rdc-necessite-de-louverture-du-front-mediatique-pour-neutraliser-les-groupes-armes-2' => '/2020/07/17/jonction-rdc-necessite-de-louverture-du-front-mediatique-pour-neutraliser-les-groupes-armes/',
	'/2017/08/31/totalement-mondial-2018-une-prime-colossale-sera-donnee-aux-tunisiens-sils-battent-deux-fois-la-rdc-2' => '/2017/08/31/totalement-mondial-2018-une-prime-colossale-sera-donnee-aux-tunisiens-sils-battent-deux-fois-la-rdc/',
	'/2017/09/03/totalement-rdc-vs-tunisie-lun-des-meilleurs-joueurs-tunisiens-sera-absent-ce-mardi-2' => '/2017/09/03/totalement-rdc-vs-tunisie-lun-des-meilleurs-joueurs-tunisiens-sera-absent-ce-mardi/',
	'/2017/09/09/totalement-course-du-rwanda-2017-goma-cycling-club-sera-de-la-partie-pour-la-rdc-3' => '/2017/09/09/totalement-course-du-rwanda-2017-goma-cycling-club-sera-de-la-partie-pour-la-rdc/',
	'/2017/09/21/totalement-le-leopard-u20-jackson-lunanga-senvole-pour-kinshasa-sur-demande-de-la-s-vclub-2' => '/2017/09/21/totalement-le-leopard-u20-jackson-lunanga-senvole-pour-kinshasa-sur-demande-de-la-s-vclub/',
	'/2019/03/27/totalement-u23-diadie-samandjare-meilleur-fusil-du-mali-la-rdc-doit-faire-attention-2' => '/2019/03/27/totalement-u23-diadie-samandjare-meilleur-fusil-du-mali-la-rdc-doit-faire-attention/',
);
if ( isset( $tth_map[ $tth_path ] ) && ! headers_sent() ) {
	header( 'Location: https://tictachebdo.cd' . $tth_map[ $tth_path ], true, 301 );
	exit;
}
