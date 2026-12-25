# Journal des versions — DINAC Comptable

Les numéros **web**, **Windows** et **Android** évoluent séparément.
Les tags GitHub `v0.1.x` de `dinac-comptable-windows` restent les **installateurs Windows historiques** ( Releases jusqu’à 0.1.16). Ils pointent tous vers `main` (`d61b700`, README seul). Les sources versionnées utilisent les préfixes `web-v*`, `windows-v*`, `android-v*`.

Dépôt unique des sources : https://github.com/stickrdc-paulin/dinac-comptable-windows  
APK : https://github.com/stickrdc-paulin/dinac-comptable-android  
Live web : https://dinac.stickrdc.cd

Aucune fusion vers `main` sans accord.

---

## Web (https://dinac.stickrdc.cd)

### 0.1.148 — 25 déc. 2026
- Les comptes officiels OHADA SYCEBNL s’installent d’office dans le livre d’exercice et dans le livre réel, sans écriture et sans reprendre les données d’un livre dans l’autre.
- Un compte officiel ne peut être ni modifié ni supprimé. Un nouveau compte peut seulement prolonger un compte officiel.
- Les prolongements déjà retenus pour la saisie, dont `521000`, `571000`, `552000` et `162000`, restent ouverts s’ils manquent.
- Web seulement. Part de la 0.1.147. `main` n’est pas fusionné. Windows et Android ne sont pas publiés.

### 0.1.147 — 25 déc. 2026
- Le plan officiel SYCEBNL est chargé avec le code, sans chemin du poste de compilation. Les pages qui lisent le plan, dont Plan comptable, peuvent s’ouvrir après un déploiement Linux.
- Web seulement. Part de la 0.1.146. `main` n’est pas fusionné. Rien n’est déployé dans ce passage.

### 0.1.146 — 25 déc. 2026
- Un avenant d’essai peut être proposé dans le livre d’exercice. L’engagement de la ligne reste visible, en USD puis en CDF.
- Web. Part de la 0.1.145. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les essais restent dans le livre d’exercice local.

### 0.1.145 — 25 déc. 2026
- Le login démo réaffiche les logins et les mots de passe du seed local. Aucun mot de passe du live n’est montré.
- L’API locale accepte l’origine Android Vite `127.0.0.1`.
- La synchronisation envoie le motif d’absence et le fichier joint de chaque écriture.
- Web. Part de la 0.1.144. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les essais restent dans le livre d’exercice local.

### 0.1.144 — 25 déc. 2026
- Le login démo n’affiche plus de mot de passe. Un clic préremplit le compte local.
- La colonne Pièce des journaux montre le n° saisi, le fichier joint, ou le journal et le numéro d’écriture lorsque la pièce existe.
- Web. Part de la 0.1.143. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les essais restent dans le livre d’exercice local.

### 0.1.143 — 25 déc. 2026
- La pièce de change s’affiche équilibrée lorsque le bilan légal en francs est juste. Les quantités natives USD et CDF restent visibles.
- Les exports CSV écrivent 0,00, jamais 0.
- L’avenant de dépense montre l’engagement en USD puis en CDF.
- `/api/tresorerie/soldes` sépare le solde USD et le solde CDF. Les deux devises ne sont plus additionnées.
- La synchronisation envoie le cours `taux_cdf` de chaque ligne. Windows et Android calculent alors le bilan légal en francs avec ce cours.
- Web. Part de la 0.1.142. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les essais restent dans le livre d’exercice local.

### 0.1.142 — 25 déc. 2026
- Les deux bilans observables USD et CDF restent visibles, USD en premier. Le bilan légal en francs montre d’abord la devise d’origine, puis la contrevaleur.
- L’export actuel du bilan est conservé. Un export complet se fait en CDF, en USD, ou les deux. L’export USD ne remplace pas le bilan légal.
- L’engagement budgétaire se lit en USD et en CDF. La réconciliation range la caisse en 571 et le mobile money en 552.
- La clôture de projet traite 162 à 164 et 462 à 464. Le choix des fonds non utilisés est réservé à l’ordonnateur.
- Un virement ou une conversion de trésorerie seule reste sur la ligne budgétaire du projet. La quote-part 462/463/464 vers 702 reste sur la ligne de fonds d’administration.
- Web. Part de la 0.1.141. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites. Les essais de cette version ont été faits dans le livre d’exercice local seulement.

### 0.1.141 — 25 déc. 2026
- La liste de choix d’un compte montre chaque nom officiel et son numéro, sans couper la dernière ligne. Un nom officiel long reste lisible dans le champ, avec le numéro.
- Les comptes retenus et le verrou de l’annexe SYCEBNL ne changent pas.
- Web. Part de la 0.1.140. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.140 — 25 déc. 2026
- Les écrans de plan, de réception de fonds, de conversion et de règlement disent le geste en français clair. Un gestionnaire choisit le compte par son nom officiel. Le libellé officiel et le numéro restent affichés pour le comptable.
- Les comptes retenus et le verrou de l’annexe SYCEBNL ne changent pas.
- Web. Part de la 0.1.139. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.139 — 25 déc. 2026
- Le règlement en USD d’une créance ou d’une dette isole l’écart entre le cours du jour et le coût historique sur `676000` ou `776000`. `656` et `756` restent fermés.
- Le verrou de l’annexe SYCEBNL reste en place. Les fonds `162` à `164` et `462` à `464` restent hors de ce règlement.
- Web. Part de la 0.1.138. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.138 — 25 déc. 2026
- La création de compte, la saisie et le change n’admettent que les comptes de l’annexe SYCEBNL et leurs prolongements autorisés. `656` et `756` restent fermés.
- `676000` et `776000` restent réservés à la clôture des disponibilités et au règlement d’un emprunt ou d’un prêt. Le règlement commercial ne les utilise pas.
- Web. Part de la 0.1.137. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.137 — 25 déc. 2026
- Le règlement d’un emprunt ou d’un prêt en USD isole l’écart entre le cours du jour et le coût historique sur `676000` ou `776000`. Comptes retenus : `181`, `182`, `188`, `271`, `272`.
- Le règlement commercial des créances et des dettes reste sans `676` ni `776`. `656` et `756` ne sont pas ouverts.
- Web. Part de la 0.1.136. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.136 — 25 déc. 2026
- `478100` et `478200` sont retirés. Une nouvelle saisie sur ces numéros est refusée. Les écritures déjà postées restent lisibles.
- La pièce de change suit l’Acte uniforme et le chapitre 22 : la trésorerie cède une devise et reçoit l’autre, au cours du jour. La pièce s’équilibre en contrevaleur CDF. Elle n’équilibre pas le CDF natif et l’USD natif séparément.
- La clôture des devises ajuste les disponibilités contre `676` ou `776`. Les créances et les dettes passent par les écarts de conversion. Une perte latente est provisionnée en `194`.
- Les réceptions de fonds restent sur `162` à `164` et `462` à `464`.
- Web. Part de la 0.1.135. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.135 — 25 déc. 2026
- Chaque pièce équilibre le CDF natif et l’USD natif. La contrevaleur CDF seule ne suffit plus.
- Pas de conversion automatique à la saisie. La conversion est une écriture de change séparée, au taux fixé par la direction. Aucun gain ni perte de change.
- L’Acte uniforme ne fournit aucun compte qui tienne cet équilibre natif. `478100` et `478200` restent pour cela, sans être des comptes de l’annexe. Aucun numéro nouveau.
- Les réceptions de fonds restent sur `162` à `164` et `462` à `464`. `701000` et `751000` ne reçoivent plus de fonds.
- Web. Part de la 0.1.134. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.134 — 25 déc. 2026
- Les nouvelles réceptions de fonds d’un projet de développement créditant `162` à `164` si investissement et `462` à `464` si fonctionnement, selon la destination. `701000` et `751000` ne reçoivent plus de fonds.
- Les positions `478100` et `478200` sont retirées du seed. Le change officiel sort une devise de trésorerie et fait entrer l’autre, au cours du jour. L’écart de cours va en `676` ou `776`. Les quantités natives CDF et USD de la trésorerie restent celles réellement détenues. La pièce s’équilibre en contrevaleur CDF.
- La réévaluation de clôture porte l’écart sur le compte réévalué, contre `676` ou `776`. Les soldes natifs de trésorerie ignorent cette pièce de réévaluation.
- Le seed et les données de démonstration du livre d’exercice suivent ces comptes. Les écritures déjà postées ne sont pas réécrites. Web. Part de la 0.1.133. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.133 — 25 déc. 2026
- Relecture de l’annexe : `701000` et `751000` ne sont plus reportés vers `462000` ni `707000`. Une nouvelle saisie sur ces comptes, lorsqu’ils portent encore le sens legacy, est refusée. Les fonds d’un projet de développement vont aux comptes `162` à `164` et `462` à `464` ; les autres ressources sont des produits selon leur nature.
- Les positions techniques `478100` et `478200` restent celles des nouvelles pièces de change. `478600` et `479700` ne sont pas des positions de change dans l’annexe.
- Caisse `531000` → `571000` et mobile money `571000` → `552000` sont confirmés par les libellés de l’annexe.
- Les écritures déjà postées restent intactes. Web. Part de la 0.1.132. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.132 — 25 déc. 2026
- Le plan seed et les libellés suivent l’arbre officiel SYCEBNL de l’Acte uniforme. Un sous-compte peut seulement prolonger un compte de cette liste. Les numéros libres sont refusés à la création et à la modification.
- Un compte déjà posté dont le sens s’écarte de l’officiel reste lisible. Les écritures déjà postées ne sont pas réécrites. Une nouvelle saisie est reportée sur le compte officiel correspondant, dans le livre d’exercice et le livre réel.
- Caisse 571, banque 521 et mobile money 552 gardent CDF et USD sur le même numéro. Les positions de change des nouvelles pièces sont 478600 et 479700.
- Web. Part de la 0.1.131. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.131 — 24 déc. 2026
- La vue des exercices s’applique sur PostgreSQL 13. Le filtre du livre courant isole les jumeaux, y compris lorsque la vue s’exécute avec les droits de son propriétaire.
- Web. Part de la 0.1.130. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.130 — 24 déc. 2026
- Deux livres jumeaux : exercice et réel. Mêmes écrans et mêmes règles. Chaque jumeau a ses exercices, taux, paramètres RH, barème et données. Le réel part vierge.
- Un exercice ouvert est indispensable pour ouvrir une période. Le livre réel reçoit un exercice vide de l’année civile, sans reprendre les dates d’état, les taux ni le barème d’exercice.
- Les utilisateurs réels sont communs. Un compte réel choisit « S’exercer en démo » ou « Écritures réelles ». Un compte démo reste dans le jumeau d’exercice, sans limite de sessions.
- Le paramétrage du livre réel est réservé à un compte réel explicitement sur le livre réel.
- Web. Part de la 0.1.129. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.129 — 24 déc. 2026
- Le livre réel n’affiche plus le plan, les tiers, les journaux, les fiches RH, les fonds, les bailleurs, les parts bailleur, le compte bancaire ni le profil d’exercice. Ces données restent dans le livre d’exercice. Rien n’est supprimé.
- Fonds et bailleurs suivent le livre, comme les projets. La saisie ne présélectionne plus un fonds unique.
- Une création faite dans le livre réel y reste, y compris le même code qu’en exercice.
- Les exercices 2025 et 2026 restent ouverts. Les taux de change admin restent communs.
- Web. Part de la 0.1.128. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.128 — 24 déc. 2026
- Un client ancien, sans livre déclaré, n’écrit que dans le livre d’exercice. Le livre réel n’accepte une écriture que d’une session réelle explicitement sur le livre réel.
- Les comptes démo restent en exercice seulement, y compris lorsque la session vient de Windows ou d’Android.
- Windows et Android à jour déclarent le livre. Un compte réel y voit « S’exercer en démo » et « Écritures réelles », comme le web.
- Web. Part de la 0.1.127. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.127 — 24 déc. 2026
- Le livre réel commence vierge : aucune écriture, aucun solde, aucun projet prérempli. PRJ-DN03 n’y apparaît pas.
- Toutes les données déjà présentes, y compris la pièce 290888 à 1 000,00 USD et les exercices 2025 et 2026, restent dans le livre d’exercice. Rien n’est supprimé.
- Les comptes démo restent dans le livre d’exercice. Un compte réel arrive sur le livre réel vierge et peut basculer vers « S’exercer en démo ».
- Windows et Android ont le même choix de livre que le web. Les installateurs ne sont pas publiés.
- Ouvrir l’exercice suivant dans un livre ne ferme pas cet exercice dans l’autre livre.
- Les lectures et écritures de clôture ne voient que le livre courant, même si le rôle PostgreSQL contourne la RLS. Un livre ne reprend pas les reports de l’autre.
- Web. Part de la 0.1.126. `main` n’est pas fusionné. Rien n’est déployé. Les données live ne sont pas écrites.

### 0.1.126 — 24 déc. 2026
- Deux livres séparés : un livre d’exercice et un livre réel. Un compte en démo n’écrit que dans le livre d’exercice. Un compte réel n’écrit que dans le livre choisi.
- Les comptes démo admin, validateur, saisie1, tresorerie et lecture restent dans le livre d’exercice. Un compte réel arrive sur le livre réel et peut basculer vers « S’exercer en démo » ou revenir aux « Écritures réelles ».
- Les états, journaux, trésorerie, balance et bilan suivent le livre choisi. USD et CDF restent natifs, montants 0,00, USD en premier. Aucune contrevaleur n’est inventée.
- PRJ-DN03 appartient au livre réel. PRJ-ESSAI-LOGICIEL, PRJ-ESSAI-CLOTURE, PRJ-PANNEAUX-2026, PRJ-ECOLES-2025, PADI, 001, 78958, TAS et 8999PEQ appartiennent au livre d’exercice.
- Les rôles et les affectations de projets ne sont pas modifiés. La pièce 290888 et les exercices 2025 et 2026 restent dans le livre qui les porte déjà.
- Web seulement. Part de la 0.1.125. `main` n’est pas fusionné. Rien n’est déployé. Windows et Android ne sont pas publiés. Les données live ne sont pas écrites.

### 0.1.125 — 23 déc. 2026
- Build web : les symboles inutilisés de la clôture de projet sont retirés. Les pièces restent écrites dans la transaction.
- Le contrôle de types du build web n’inclut plus les sources Android et Windows. Les sources web n’importent pas ces dossiers. Le build réussit sans `@capacitor/cli`.
- Le signalement du dépassement budgétaire et l’ajout des colonnes de clôture, même si `projet_bailleurs_init` existe déjà, sont conservés.
- Web seulement. Part de la 0.1.124. `main` n’est pas fusionné. Rien n’est publié. Les données live ne sont pas modifiées.

### 0.1.124 — 22 déc. 2026
- Ouverture d’un projet déjà clos : les colonnes `rapport`, `choix_fonds`, `accord_bailleur` et `projet_cible_id` de `projet_clotures` sont ajoutées même si la marque `projet_bailleurs_init` existe déjà. L’ajout est idempotent. L’enregistrement d’une nouvelle clôture écrit `choix_fonds` et `rapport`.
- Le signalement du dépassement budgétaire dans le rapport de clôture est conservé.
- Web seulement. Part de la 0.1.123. `main` n’est pas fusionné. Rien n’est publié. Les données live ne sont pas modifiées.

### 0.1.123 — 22 déc. 2026
- Rapport de clôture de projet : chaque ligne et chaque total affichent budget, réalisé, disponible et pourcentage, USD puis CDF. Montants 0,00 avec la devise. Si le réalisé dépasse le budget, la ligne et le total le signalent. La clôture n’est pas bloquée. Aucune pièce n’est écrite pour ce motif. Le choix de l’ordonnateur sur les fonds non utilisés est inchangé.
- Web seulement. Part de la 0.1.122. `main` n’est pas fusionné. Rien n’est publié. Les données live ne sont pas modifiées.

### 0.1.122 — 22 déc. 2026
- Clôture de projet : le logiciel produit le rapport d’exécution en dépenses et produits. Le rapport est consultable, exportable en CSV et imprimable. Montants natifs, 0,00 avec USD puis CDF, sans conversion.
- S’il reste des fonds non utilisés sur 162000 ou 462000, l’ordonnateur choisit le retour au bailleur, la réaffectation aux fonds propres avec accord du bailleur, ou le transfert vers un autre projet. Le passage automatique vers 165000 n’est plus proposé.
- Sans reliquat, le rapport est quand même produit et aucun choix de fonds n’est exigé.
- L’export du rapport de clôture refuse un projet hors de l’affectation. Le transfert valide le projet cible, dates comprises, avant toute écriture. Les pièces de clôture sont atomiques. L’export CSV de l’écran conserve un libellé qui contient un point-virgule.
- Web seulement. Part de la 0.1.121. `main` n’est pas fusionné. Rien n’est publié. Les données live ne sont pas modifiées.

### 0.1.121 — 22 déc. 2026
- Compte d’exploitation : les subventions legacy 701/751 restent visibles, hors solde des opérations. La quote-part 702 n’est plus additionnée à 701. Le solde des opérations reste nul hors amortissements lorsque charges et quote-part s’équilibrent.
- Contrôle de recoupement : le résultat du bilan est ramené à la même base (hors 701/751). L’export CSV et l’impression restent bloqués tant qu’un écart réel subsiste.
- Web seulement. Part de la 0.1.120. `main` n’est pas fusionné. Rien n’est publié. Les données live ne sont pas modifiées.

### 0.1.120 — 22 déc. 2026
- Paramètres RH est découpé en quatre blocs visibles dès l’ouverture : 1. Personnel, 2. SMIG, 3. Barème, 4. Références.
- Le bouton **Ajouter une fiche** est en tête du personnel. **Modifier** reste sur chaque ligne. Une nouvelle fiche propose l’USD. Les fiches déjà enregistrées gardent leur devise et leurs montants.
- Le salaire du mois s’affiche en 0,00 avec la devise. Le SMIG reste en CDF et montre l’équivalent USD en premier. Les montants du barème s’affichent avec deux décimales et la devise CDF.
- Sur RH — paiements des salaires, une base jour ou mois vide s’affiche 0,00 avec la devise, plus en tiret.
- La page indique que la paie se fait dans RH — paiements des salaires, et que le personnel s’ajoute hors Auxiliaire.
- Web seulement. Part de la 0.1.119. `main` n’est pas fusionné. Rien n’est publié. Les données ne sont pas modifiées.

### 0.1.119 — 22 déc. 2026
- Budget prévisionnel : pour un projet à plusieurs bailleurs, chaque bailleur sauf le dernier reçoit un montant saisi à la main. Le pourcentage s’affiche à côté. Aucun autre montant n’est écrit tout seul.
- Seul le dernier bailleur reçoit le montant restant, pour que la somme fasse le total des lignes Ressource actives du projet, dans la même devise. Le montant enregistré reste un montant. USD et CDF restent séparés, sans conversion.
- Si le total Ressource de la devise est encore 0,00, le reste et le pourcentage ne sont pas calculés. Si la somme des bailleurs déjà saisis dépasse le total, le dernier bailleur n’est pas mis à un montant négatif : l’écart est montré.
- Avec un seul bailleur, aucun reste automatique. L’enregistrement des lignes budgétaires ne change pas.
- Web seulement. Part de la 0.1.118. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.118 — 22 déc. 2026
- Le SMIG reste enregistré en CDF. L’écran l’affiche en CDF et montre l’équivalent USD au taux de vente USD validé par l’admin.
- Les taxes de paie (CNSS, IRPP et retenues) se calculent en CDF. Le paiement de salaire est proposé en USD à ce même taux de vente.
- Le taux retenu est le taux de vente USD, parce que payer en USD un montant calculé en CDF est une conversion CDF vers USD. Le taux d’achat et le taux direction ne sont pas utilisés. Aucun troisième taux n’est créé.
- Le paiement de salaire utilise le taux de vente USD et emporte l’USD plus le résidu CDF d’arrondi. Les positions 478 équilibrent chaque devise native. Le lien RH accepte ce paiement USD et ce résidu CDF. Les autres saisies gardent le taux direction.
- La RH ne poste pas l’écriture. La version reste 0.1.118 : le changement reste dans la même demande, non déployée.
- Web seulement. Part de la 0.1.117. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.117 — 22 déc. 2026
- Saisie des écritures : les portes s’affichent dans l’ordre Achats à crédit, Sortie, Entrée, Interne, Report.
- La porte Diverses s’appelle Interne. Le comportement comptable de cette porte reste le même. L’identifiant interne reste DIVERSES.
- Les textes d’aide de la saisie nomment Interne et suivent ce même ordre.
- Les journaux de consultation gardent leurs noms, dont Opérations diverses et Opérations internes.
- L’USD est le premier choix et la première devise affichée sur les opérations. Le CDF reste choisissable. Pas de conversion automatique. Les deux devises restent natives.
- Web seulement. Windows et Android n’ont pas ces écrans dans ce dépôt. Part de la 0.1.116. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.116 — 22 déc. 2026
- Au chargement, le schéma crée s’ils manquent la table des engagements autorisés, la table des avenants de budget, et la colonne de projet des ordres de salaire.
- Ces créations se jouent même si le rattachement initial des bailleurs est déjà marqué. Rien n’est supprimé. Les écritures ne sont pas réécrites.
- Part de la 0.1.115. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.115 — 22 déc. 2026
- Le personnel s’ajoute et se modifie dans Paramètres RH et dans RH — paiements des salaires.
- L’Auxiliaire ne propose plus le type Agent. Fournisseurs, clients, prestataires et autres tiers restent.
- Les tiers Agent déjà enregistrés restent consultables : écritures, lettrage et soldes 467. Ils ne s’ajoutent plus.
- La paie reste la fiche RH, le bulletin, l’ordre et les comptes 641 et 421. Les fournisseurs restent les tiers, le compte 401, les achats et les échéances.
- Web seulement. Windows et Android ne sont pas portés. Part de la 0.1.114. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.114 — 22 déc. 2026
- Une ligne de dépense déjà enregistrée ne change plus de montant, de phase, de projet ou de préfixe sans un avenant.
- L’avenant est validé par le bailleur ou par le décideur. Le préparateur ne valide pas. Tant que l’avenant n’est pas validé, l’ancienne ligne reste en vigueur.
- La création initiale d’une ligne de dépense reste possible selon les droits déjà en place. Une ligne de ressource se modifie encore sans avenant, sauf si la modification change une dépense.
- Part de la 0.1.113. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.113 — 22 déc. 2026
- Les écrans RH disent personnel. Une fiche est personnel de l’organisation, sans projet, ou personnel d’un projet.
- La liste, le bulletin, l’ordre et les paiements montrent l’affectation. Les totaux de projet ne mélangent plus le personnel de l’organisation.
- Un paiement de personnel de projet exige le projet de la fiche. Un paiement de personnel d’organisation n’est pas imputé à un projet, et reste sur une ligne sans projet.
- L’ordre d’un salaire de projet suit les fonds de ce projet. Un salaire d’organisation suit la trésorerie de l’organisation, hors lignes de projet.
- Les rappels affichent le projet, ou « Personnel de l’organisation ».
- L’ordonnateur et le validateur posent et lient le paiement du personnel de l’organisation. Le préparateur ne le fait pas. L’écriture d’organisation reste sans projet.
- Part de la 0.1.112. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.112 — 22 déc. 2026
- Le préparateur ne valide plus le brouillard. Seuls l’ordonnateur et le validateur valident, et « tout valider » reste filtré par les projets autorisés. La sync du préparateur place la pièce au brouillard.
- Une écriture hors administrateur exige un projet affecté. La validation du brouillard rejoue la porte Ressource / Dépense.
- Les pièces système portent la ligne quand elle est unique, sinon elles restent hors budget et n’entrent pas dans le réalisé.
- L’ordre de salaire est bloqué si les fonds de la devise sont insuffisants. Marquer payé exige une écriture de trésorerie, la devise, le projet et la ligne. Le préparateur ne valide ni bulletin ni ordre.
- Un salaire sans date prévue apparaît dans les rappels, avec sa devise. Finaliser une relance n’envoie rien et ne ferme pas la dette.
- Si la session ne peut pas être lue, aucun projet n’est montré. Les soldes de relance suivent les projets affectés, hors administrateur.
- Le SMIG bloque la validation et l’ordre s’il n’est pas saisi, ou si le taux direction manque alors que les devises diffèrent.
- Un modèle, un abonnement ou un lot sans ligne budgétaire n’entre plus au brouillard. Le dépassement de budget reste une alerte.
- Les échéances et les salaires du suivi suivent les projets affectés, hors administrateur. Une fiche à salaire de base nul est refusée comme sous le SMIG.
- Un salaire sans échéance liée reste dans les rappels du compte autorisé s’il est rattaché au projet de la fiche ou de l’ordre. Sans projet, l’administrateur le voit et l’écran dit qu’il manque le projet. La liste des tiers de l’écran des échéances suit les projets affectés, hors administrateur.
- Part de la 0.1.111. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.111 — 22 déc. 2026
- L’ordonnateur ou le validateur autorise un plafond d’engagement par projet et par devise, sur une facture bailleur encore impayée ou sur une somme décidée.
- Sans autorisation, ou au-delà du plafond, une livraison, un travail d’agent ou une facture fournisseur avant fonds est refusé. Si les fonds de la devise sont déjà reçus, l’achat à crédit reste permis.
- Le plafond n’augmente pas les fonds disponibles et ne solde pas la facture bailleur. La réception en trésorerie solde cette facture. Le paiement reste bloqué sans fonds reçus.
- Part de la 0.1.110. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.110 — 22 déc. 2026
- Une facture bailleur, une livraison fournisseur ou un travail d’agent peut être constaté avant l’arrivée des fonds. L’écriture va au bilan en créance ou dette, sans trésorerie fictive. CDF et USD restent séparés.
- La constatation sans caisse ne change pas les fonds disponibles. Le paiement reste bloqué tant que les fonds et la trésorerie de la devise ne sont pas là. Il ne solde la facture que s’il est dans les livres.
- La ligne de ressource accepte 408 et 41, puis l’encaissement 521/408. L’achat à crédit, le change automatique et les lignes budgétaires restent en place.
- Part de la 0.1.109. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.109 — 22 déc. 2026
- Réunit la liaison ligne budgétaire / comptes et le change automatique avec plafond natif des fonds projet.
- L’achat à crédit refuse une ligne incompatible, une pièce mixte, un projet sans fonds reçus dans la devise de la charge, une dépense hors période et un projet clos. Il n’ouvre pas de change : ce n’est pas une sortie de trésorerie.
- Le règlement ultérieur garde la ligne de l’achat. Le change s’ouvre seulement si la trésorerie de la même devise ne peut pas sortir. Le plafond projet s’applique à la validation dans les livres, y compris après le brouillard.
- Part des branches 0.1.108. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.108 — 22 déc. 2026
- À la saisie, au brouillard, à la validation, au lot et à la sync, chaque charge, immobilisation ou produit de la pièce doit porter le préfixe de la ligne budgétaire choisie. Une pièce mixte 601 et 641 sur ACH est refusée. Même règle pour une ressource et pour une dépense.
- La trésorerie de classe 5 et la contrepartie de règlement déjà prévue peuvent accompagner. Le paiement 401/521 d’un achat à crédit déjà saisi sur ACH reste possible.
- Le message nomme la ligne et le compte. L’exécution budgétaire et les statistiques ne comptent un mouvement sur une ligne que si le préfixe correspond.
- Une dépense ou un règlement dans une devise, alors que la trésorerie ou les fonds projet sont dans l’autre, ouvre tout seul les positions 478100 / 478200 au taux admin. L’utilisateur n’a plus à choisir le mode pour que la pièce passe.
- Le plafond des fonds projet ne convertit plus en contrevaleur CDF. Une dépense USD exige des fonds USD reçus ; une dépense CDF exige des fonds CDF reçus. Après le change ouvert sur la pièce, le contrôle porte sur la devise réellement décaissée.
- Les disponibles affichés restent natifs. Ces deux corrections ont d’abord été préparées séparément en 0.1.108. Part du web 0.1.107. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.107 — 22 déc. 2026
- Le cycle du projet est regroupé dans Paramètres → Projets : dates, préparation, prorogation, suivi et clôture de projet.
- L’entrée séparée « Clôture de projet » est retirée du menu Saisie. L’ancienne adresse `/cloture-projet` ouvre Projets.
- La clôture d’exercice reste distincte. Tableaux triables. Montants 0,00 avec USD ou CDF. Part du web 0.1.106. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.106 — 22 déc. 2026
- Paie RDC : CNSS 5 % / 13 % (décret 18/041), ONEM 0,5 % (arrêté 028/2025), IRPP barème DGI 2026, assiette hors logement et transport. INPP paramétrable.
- Bulletin figé à la validation, rééditable tel quel. Clôture du mois de paie distincte de l’exercice.
- Ordre de paiement = nets des bulletins validés. Blocage si fiche sous SMIG, montant ≠ net, ou bulletin non validé. Fonds USD puis CDF affichés.
- « Marquer payé » sans écriture liée interdit. Livre de paie, cumuls, historique des bases, modèle d’écriture SYCEBNL non posté.
- Acomptes et rappels du même mois. Part du web 0.1.105. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.105 — 22 déc. 2026
- Menu Consultation → Statistiques et évolutions : graphiques et tableaux pour l’évaluation de projet (ressources reçues, dépenses, fonds disponibles, exécution budgétaire).
- Tout sort des écritures comptabilisées ; USD puis CDF natifs, montants 0,00 avec la devise ; filtres exercice / période / projet ; tableaux triables par clic sur le titre de colonne.
- Part du web 0.1.104. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.104 — 21 déc. 2026
- Chaque projet a une date d’ouverture, un début de préparation, un début d’exécution et une date de fin. La préparation commence au plus tôt à l’ouverture et se termine au début d’exécution.
- Avant le début d’exécution, les fonds peuvent être reçus. Seules les dépenses de préparation sont permises. Une dépense d’exécution est refusée. À partir du début d’exécution, les dépenses de préparation sont refusées et les dépenses d’exécution sont permises dans la période du projet.
- La prorogation reste possible seulement avant la date de fin. L’historique garde l’ancienne fin, la nouvelle fin, le motif et l’utilisateur.
- La clôture de projet est distincte de la clôture d’exercice. Elle lit les soldes natifs USD puis CDF, les fonds non consommés et les engagements, écrit les pièces dans le journal unique, puis bloque les nouvelles écritures. La consultation reste ouverte.
- Les montants restent 0,00 avec la devise, USD avant CDF. Aucune conversion. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.103 — 21 déc. 2026
- La clôture vise l’exercice encore ouvert le plus ancien. On peut clôturer 2025 alors que 2026 est déjà ouvert.
- Les reports à-nouveaux s’enregistrent dans l’exercice suivant même s’il existe déjà, sans effacer ses écritures. 2026 reste utilisable.
- La réévaluation se pose sur l’exercice en cours de clôture, pas sur l’exercice le plus récent.
- Les pièces de reports sont présentées USD puis CDF, soldes natifs. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.102 — 21 déc. 2026
- Le bilan affiche les soldes natifs USD puis CDF, y compris en comparatif N / N−1. La contrevaleur n’est plus montrée comme un montant CDF. Un compte fournisseurs débiteur en CDF et créditeur en USD reste visible des deux côtés, avec les devises natives.
- Une écriture est refusée si un compte est inactif, hors plan, ou hors classes 1–7. Le contrôle des états signale un compte mouvementé qui ne peut pas atteindre le bilan.
- Part du web 0.1.101. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.101 — 21 déc. 2026
- Régler une ligne en retard ouvre la Sortie avec le montant, la devise, le tiers, le compte à payer et la ligne budgétaire déjà remplis. Si la pièce d’origine porte une ligne, elle est reprise. Sinon, une ligne de dépense du projet est proposée.
- Le montant prérempli s’affiche 50,00, avec la virgule, et la devise CDF ou USD à côté. Le montant réglé ne peut pas dépasser le solde ouvert. Rien n’est écrit avant confirmation.
- Le disponible de trésorerie n’est plus affiché 0,00 avant la lecture des soldes. Un règlement de 50,00 CDF passe si le compte a les fonds, et reste bloqué si le compte choisi n’en a pas.
- La version 0.1.100 reste celle de la PR 121 (deux lignes de ressources). Ce travail reprend le regroupement Relances / Échéances et retards. Part du web 0.1.99. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.99 — 21 déc. 2026
- Saisie des écritures, porte Achats à crédit : la date d’échéance est obligatoire, avec le fournisseur, le projet et la ligne budgétaire de dépense.
- À l’enregistrement ou à la validation, l’échéance part dans Échéances et retards pour le suivi des paiements. Une échéance payée ou soldée sort des retards.
- Un achat à crédit déjà présent sans date reste visible, avec « Échéance à préciser ». Aucune date n’est inventée. Les montants restent dans leur devise native : USD puis CDF, devise à côté du montant, zéro affiché 0,00.
- Part du web 0.1.98. Le titre Saisie des écritures et le tri des colonnes sont conservés. Windows et Android 0.1.94 portent le même geste. Rien n’est publié. `main` n’est pas fusionné.

### 0.1.98 — 21 déc. 2026
- Regroupe le web 0.1.97 (bailleurs, affectation des projets hors administrateur) et le budget : USD puis CDF, formulaire sans code de compte, codification automatique.
- La création d’une ligne demande le libellé, le projet, Ressource ou Dépense, et les montants. Aucun code de compte n’est demandé.
- Une ligne Fournisseurs, un préfixe 467 ou un préfixe 5 reste sans type forcé et se lit par son libellé, avec « Type à préciser ».
- Part du live 0.1.96. Le titre Saisie des écritures est conservé. `main` n’est pas fusionné. Rien n’est publié.

### 0.1.97 — 21 déc. 2026
- Paramètres → Bailleurs : créer, modifier et lister les bailleurs. DINAC existe comme bailleur (BAIL-DINAC), au même titre que les autres, même s’il est l’exécutant. Les fonds propres passent par DINAC.
- Un bailleur peut être rattaché à un ou plusieurs projets. Un projet peut avoir un ou plusieurs bailleurs. Un projet actif sans bailleur n’est pas opérationnel : aucune écriture n’y est acceptée.
- Saisie des écritures : le choix du projet propose uniquement ses bailleurs. S’il n’y en a qu’un, il est prérempli. BAIL-UNESCO n’est plus prérempli pour tous les projets.
- Les projets déjà en base, dont PRJ-DN03, sont rattachés à un bailleur existant ou à DINAC. Aucun fonds n’est inventé. La pièce 290888, l’exercice 2026 et les comptes démo restent inchangés. L’affectation des projets hors administrateur et le titre Saisie des écritures sont conservés. `main` n’est pas fusionné.

### 0.1.96 — 21 déc. 2026
- L’affectation des projets s’applique à tous les rôles sauf l’administrateur : préparateur, validateur, vérificateur, Lecteur, et tout autre rôle hors admin.
- Sans projet affecté, le compte ne voit aucun projet. Un projet non affecté ne sort pas, même en demandant son identifiant.
- L’administrateur voit et contrôle tous les projets, sans affectation. L’affectation se fait sur Droits / utilisateurs.
- Part du live 0.1.95. Le titre Saisie des écritures est conservé. Cette version ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.95 — 21 déc. 2026
- L’ordonnateur affecte un ou plusieurs projets à un Lecteur. Sans projet affecté, le Lecteur ne voit aucun projet : listes, saisie, journaux, grand livre, balance, états, budgets, exports et synchronisation.
- Un projet non affecté ne sort pas, même en demandant son identifiant. Une pièce n’est visible que si toutes ses lignes portent un projet affecté.
- Ordonnateur, validateur, préparateur et vérificateur gardent tous les projets.
- Part de la source GitHub 0.1.94, elle-même partie du live 0.1.93. Cette version ne reclasse pas les réceptions 2025, ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.94 — 21 déc. 2026
- Porte Entrée : dès le choix du projet, la liste ne propose que les lignes de ressources actives (ARES, FADM, FINV, SUB, 701, 16500, 164, et les autres lignes de ressources). Les lignes de dépenses et la quote-part QPAD restent hors de cette porte.
- Sortie, Diverses, Report et Achats à crédit gardent toutes les lignes actives du projet.
- Le menu, le titre, l’aide et les messages affichent **Saisie des écritures**. Les portes restent les mêmes. L’adresse `/saisie-assistee` est conservée.
- Cette version ne reclasse pas les réceptions 2025, ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.93 — 21 déc. 2026
- Saisie assistée : après le choix du projet, la liste propose de nouveau les lignes actives de ce projet, sur Entrée, Sortie, Diverses, Report et Achats à crédit.
- Porte Entrée : quand la contrepartie est un compte de fonds ou de subvention, la liste ne propose que les lignes de ressources actives du projet (FINV, FADM, SUB, 701, 16500, 164, ARES, et les autres lignes de ressources). Les lignes de dépenses restent pour les sorties, les achats à crédit et les autres emplois. Les autres portes gardent toutes les lignes actives du projet.
- Cette version ne reclasse pas les réceptions 2025, ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.92 — 21 déc. 2026
- Saisie assistée : **Achats à crédit** est placé à côté des portes Entrée, Sortie, Diverses et Report. Un achat à crédit n’est pas une sortie de trésorerie : charge ou immobilisation contre fournisseur. Projet et ligne budgétaire restent obligatoires. CDF et USD restent séparés. Fournisseur enregistré ou nom occasionnel.
- Cette version ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.91 — 21 déc. 2026
- Auxiliaire : le code d’un nouveau tiers est automatique et progressif, séparé pour chaque type. Il suit le dernier code de cette série. Les fiches déjà enregistrées ne sont pas renumérotées.
- Cette version ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.90 — 21 déc. 2026
- Paiement : dès que le compte fournisseur est choisi, la liste montre les fournisseurs enregistrés dans l’auxiliaire tiers. Un nom occasionnel peut être saisi sans fiche permanente. Ce nom figure sur la pièce.
- La Saisie assistée s’ouvre sur Entrée, Sortie, Diverses et Report. La porte filtre les comptes et le parcours. Le journal reste un attribut de la pièce.
- Cette version ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.89 — 21 déc. 2026
- La Saisie assistée s’ouvre sur Entrée, Sortie, Diverses et Report. La porte filtre les comptes et le parcours. Le journal reste un attribut de la pièce.
- Cette version ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.88 — 21 déc. 2026
- L’exécution budgétaire montre aussi une ligne inactive dès qu’elle porte des écritures comptabilisées. Les montants restent ceux du journal.
- Cette version ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.87 — 21 déc. 2026
- Les fonds reçus du projet restent le montant crédité sur 101/162/462/701… La quote-part 702 ne les diminue pas. Les fonds disponibles = reçus − utilisés.
- Le tableau emplois–ressources suit le même montant de ressources, hors quote-part 702.
- Cette version ne clôture pas 2026, ne change pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.86 — 21 déc. 2026
- Un exercice antérieur reste lisible par ses dates, même si 2026 reste ouvert. Les états, l’export, le budget et les fonds projet suivent l’exercice demandé.
- Le solde des opérations d’exploitation laisse visibles les gains et pertes de change 776/676, sans les compter dans ce solde. La quote-part 702 reste la ressource d’exploitation.
- Les fonds reçus du projet ne comptent plus les gains de change. CDF et USD restent séparés.
- L’exécution budgétaire affiche le réalisé USD à côté du réalisé CDF, sans contrevaleur.
- Cette version ne clôture pas 2026, ne change pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.85 — 21 déc. 2026
- Les lignes budgétaires manquantes sont créées à 0,00 sur le projet de la pièce. Chaque écriture déjà saisie est rattachée. Les montants, devises, comptes et libellés restent inchangés.
- Le décideur peut modifier le budget prévu. Le lecteur reste en lecture seule.

### 0.1.84 — 21 déc. 2026
- Saisie : la ligne budgétaire est obligatoire, au même niveau que le projet. Le libellé de la pièce reste saisi à la main. La ligne proposée appartient au budget du projet choisi.
- Un dépassement alerte, sans bloquer la pièce. CDF et USD restent séparés.
- Exécution budgétaire : le réalisé suit le projet et la ligne. Chaque projet peut avoir son propre budget, y compris avec les mêmes codes.
- Les écritures déjà saisies sont rattachées à une ligne du budget de leur projet, d’après les comptes déjà comptabilisés. Montants, devises CDF et USD, comptes et libellés restent inchangés. Une pièce sans correspondance unique n’est pas forcée.
- Cette version ne clôture pas 2026, ne change pas le montant de la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.83 — 21 déc. 2026
- Saisie : le Validateur voit deux choix, **Écrire dans les livres** et **Placer au brouillard**. L’Ordonnateur a les mêmes choix. Le Préparateur reste au brouillard. Le Lecteur ne saisit pas.
- L’écriture directe dans les livres est refusée au Préparateur, y compris par l’API. CDF et USD restent séparés. Les états SYCEBNL restent en place. Le brouillard reste disponible.
- Cette version ne clôture pas 2026, ne touche pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.82 — 21 déc. 2026
- États : l’export de la balance ne répond plus 409 après une charge USD. La neutralisation 462 → 702 se fait dans la devise de la charge. CDF et USD restent séparés. Les états SYCEBNL restent en place.
- Journaux : un écran crée un journal. Le journal créé apparaît ensuite dans la Saisie assistée. VE, AC et TR restent hors porte.
- Le brouillard reste la porte de validation. Cette version ne clôture pas 2026, ne touche pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.81 — 21 déc. 2026
- Saisie : une charge en USD se valide. La quote-part 702 se compare aux charges au taux de la ligne, en CDF. CDF et USD restent séparés dans les livres.
- Le brouillard dit en français pourquoi une quote-part 702 est refusée.
- Cette version ne clôture pas 2026, ne touche pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.80 — 21 déc. 2026
- Plan : fiche Compte précédent / Compte suivant, comme le parcours de liste Sage. Le plan reste SYCEBNL, CDF et USD.
- Saisie : trésorerie, change, OD et lignes se tapent par numéro de compte. Tab retient le compte. La pièce passe encore par le brouillard.
- Grand livre et lettrage : le compte se tape par son numéro. Vide au grand livre = tous les comptes.
- Cette version ne clôture pas 2026, ne touche pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.79 — 21 déc. 2026
- Plan : liste Type Détail ou Total, filtre Tous / Actifs / Mis en sommeil, Atteindre un compte, fiche du compte avec Interroger. Le plan reste SYCEBNL, CDF et USD.
- Saisie : le compte à payer se tape par son numéro, comme en Sage. Tab retient le compte. La pièce passe encore par le brouillard.
- Clôture : lettrage des tiers, ouverture du journal à imprimer, Interroger depuis les reports. L’exercice 2026 reste ouvert.
- Cette version ne clôture pas 2026, ne touche pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.78 — 21 déc. 2026
- Saisie assistée : le projet unique s’ouvre déjà choisi. Le justificatif reste sous Justificatif. Paiement et Encaissement n’affichent plus le sens déjà choisi. Le taux direction n’apparaît que pour un paiement dans l’autre devise ou mixte. CDF et USD restent séparés.
- Cette version ne clôture pas 2026, ne touche pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.77 — 21 déc. 2026
- Saisie assistée : Banque, Caisse et Mobile Money ouvrent Paiement ou Encaissement. Change, OD et lignes restent sous Autres opérations. OD ouvre OD ou multi-lignes. Reports à-nouveaux ouvre multi-lignes.
- Export : le fichier des écritures porte la devise de chaque ligne. La page Export propose aussi le compte de résultat, les emplois et ressources, l’exploitation, la trésorerie et le budget. CDF et USD restent séparés.
- Cette version ne clôture pas 2026, ne touche pas la pièce 290888, ne supprime pas les comptes démo et ne fusionne pas `main`.

### 0.1.76 — 20 déc. 2026
- Compte de résultat : colonne Devise, montants CDF ou USD, totaux séparés. L’export CSV garde la devise.
- Saisie assistée : le journal ouvre la pièce tout de suite. Les pièces déjà dans les livres et l’extourne restent repliées. Les comptes démo restent en place.
- Cette version ne clôture pas 2026, ne touche pas la pièce 290888 et ne fusionne pas `main`.

### 0.1.75 — 20 déc. 2026
- Plan : nature du compte, soldes CDF et USD, filtre par classe, bouton Interroger vers le grand livre.
- Clôture : contrôles avant clôture (brouillard et pièces non équilibrées), journal Reports à-nouveaux toujours visible, export CSV. L’exercice 2026 reste ouvert.
- États : le numéro de compte ouvre le grand livre. Impression des cinq états. CDF et USD restent séparés.
- Cette version ne clôture pas 2026 et ne change pas le plan SYCEBNL.

### 0.1.74 — 20 déc. 2026
- Saisie assistée : seule porte de saisie. Saisie d’écritures n’est plus une seconde porte ; `/ecritures` ouvre la Saisie assistée.
- Journaux de départ : Banque, Caisse, Mobile Money, Opérations diverses, Reports à-nouveaux. Un journal créé ensuite s’ajoute seul.
- Le journal choisi ouvre la pièce. Paiement, encaissement, change, OD, ligne unique et multi-lignes s’y saisissent.
- Les dernières écritures restent consultables ici : recherche, impression et export CSV. CDF et USD restent séparés.
- La consultation des journaux garde les journaux déjà utilisés, y compris les pièces historiques. La pièce 290888 reste à 1 000,00 USD.
- Brouillard, modèles, abonnements, lot, relevé et extourne restent. La pièce entre dans les livres seulement après validation.
- Cette version ne clôture pas 2026.

### 0.1.73 — 20 déc. 2026
- Saisie : recherche, impression et export CSV des dernières écritures. CDF et USD restent séparés.
- Auxiliaire : recherche, impression et export CSV de la liste des tiers.
- Traçabilité : impression et recherche. L’export CSV reste disponible.
- Budget et projets : impression, recherche et export CSV. CDF et USD restent séparés.
- Saisie assistée : impression et export CSV des modèles et des abonnements.
- Échéances : la recherche porte aussi sur les salaires et les lignes budgétisées.

### 0.1.72 — 20 déc. 2026
- États de suivi : recherche et export CSV sur chaque vue. CDF et USD restent séparés.
- Relances : recherche par tiers, type, devise ou relance. L’export CSV suit la recherche.
- Échéances : impression, recherche et export CSV.
- Rapprochement bancaire : recherche des écritures à pointer et export CSV. CDF et USD restent séparés.
- Saisie assistée : export CSV du brouillard.

### 0.1.71 — 20 déc. 2026
- Balance : colonnes Solde débiteur et Solde créditeur, CDF et USD séparés. Les totaux suivent les mêmes colonnes.
- Plan : colonnes Report et Lettrable. Le plan SYCEBNL reste inchangé.
- Saisie assistée : impression du brouillard.
- Relances : export CSV. CDF et USD restent séparés.

### 0.1.70 — 20 déc. 2026
- Lettrage des comptes : recherche par pièce, libellé, numéro ou code de lettrage, et export CSV des mouvements affichés. Changer le filtre vide la sélection.
- Auxiliaire : colonne Pièce, recherche, export CSV. CDF et USD restent séparés dans les totaux.

### 0.1.69 — 20 déc. 2026
- Grand livre : colonne Contrepartie, recherche pièce / libellé, totaux mensuels CDF et USD. L’export CSV place aussi le solde d’ouverture USD au débit ou au crédit.
- Journaux : recherche par pièce, libellé ou numéro.
- Balance : recherche par compte ou libellé.
- Plan : export CSV. Le plan SYCEBNL reste inchangé.
- Auxiliaire : changer le filtre des mouvements vide la sélection en cours.

### 0.1.68 — 20 déc. 2026
- Journaux et détail de pièce : une pièce CDF et USD affiche chaque devise, sans additionner les montants. L’équilibre se lit dans chaque devise.
- Grand livre : solde d’ouverture, totaux débit et crédit par devise, export CSV.
- Balance : l’export CSV reprend ouverture, mouvements et clôture, comme l’écran.
- Auxiliaire : filtre lettrés / non lettrés, totaux séparés CDF et USD, impression.
- Plan, relances, états de suivi, rapprochement et clôture : impression. Le plan se filtre par numéro ou libellé.

### 0.1.67 — 20 déc. 2026
- Grand livre : le solde cumulé se calcule avant le filtre lettrés / non lettrés.
- Balance : les reports à-nouveaux entrent dans l’ouverture, pas dans les mouvements de la période.
- Journaux : la liste et l’impression couvrent le même ensemble que les totaux.
- Duplication : chaque ligne garde son projet.

### 0.1.66 — 20 déc. 2026
- Journaux : le code affiché ET, ST ou OI ouvre le même journal que VE, AC ou OI. Totaux débit et crédit par devise, impression.
- Grand livre : colonnes Pièce et Lettrage, solde cumulé par compte, filtre lettrés / non lettrés, impression.
- Balance : ouverture, mouvements et clôture. Colonnes N−1 seulement s’il existe un exercice précédent.
- Lettrage : filtre des mouvements non lettrés et impression.
- Pièce : impression, et duplication au brouillard sans écrire dans les livres.

### 0.1.64 — 20 déc. 2026
- Bilan et compte de résultat : les colonnes N−1 suivent les mêmes filtres projet, fonds et bailleur que l’exercice en cours.
- Synchronisation des applications : les lignes d’écriture emportent aussi le fonds et le bailleur.

### 0.1.63 — 20 déc. 2026
- Grand livre, balance et états financiers : filtres projet, fonds et bailleur. CDF et USD restent séparés. Les recoupements d’états suivent le même filtre.

### 0.1.62 — 20 déc. 2026
- Saisie assistée : une proposition depuis le relevé reprend la devise CDF ou USD déjà enregistrée. Le sélecteur ne sert que si le relevé n’a pas de devise.

### 0.1.61 — 20 déc. 2026
- Saisie assistée : le journal proposé est le premier journal encore ouvert au compte, pas OD si OD est fermé.
- Droits par journal : le remplacement des journaux ouverts se fait d’un seul geste. Une lecture pendant ce geste ne rouvre pas les journaux fermés.
- Rapprochement bancaire : le relevé porte une devise CDF ou USD. Une proposition ne mélange pas les devises. Sans devise sur le relevé, une proposition n’est faite que si une seule devise est possible.

### 0.1.60 — 20 déc. 2026
- Droits par journal : l’ordonnateur ouvre ou ferme Entrées, Sorties, Opérations internes et Opérations diverses pour chaque compte. Sans restriction, les quatre journaux restent ouverts.
- Rapprochement bancaire : proposition automatique relevé / écriture, même montant, dates proches. Rien n’est pointé tant que la proposition n’est pas validée.
- États de suivi : soldes analytiques par projet, par fonds et par bailleur. CDF et USD restent séparés.

### 0.1.59 — 20 déc. 2026
- Le verrou d’exercice et l’écriture tiennent la même connexion. Une file d’écritures ne bloque plus le pool.
- L’exercice suivant reste fermé tant que les reports ne sont pas tous écrits. Une pièce concurrente n’entre pas dans le nouvel exercice pendant l’ouverture.

### 0.1.58 — 20 déc. 2026
- Saisie, réévaluation, clôture des journaux et ouverture des reports passent par le même verrou d’exercice. Une pièce USD ne peut plus s’enregistrer pendant que la réévaluation s’écrit.

### 0.1.57 — 20 déc. 2026
- Les API métier reconnaissent la session Windows et Android (jeton Bearer), comme le navigateur.
- Clôture : les journaux ne se ferment pas tant qu’une réévaluation due n’est pas enregistrée. Après réévaluation, plus de nouvelle pièce USD. Deux réévaluations simultanées sont sérialisées.
- Lettrage : la date de l’écriture d’écart reste dans l’exercice ouvert.
- Essai live : clôture des journaux 2026, ouverture de 2027 avec les reports, puis restauration de la sauvegarde. Pièce 290888 revenue à 1 000,00 USD. Exercice 2026 rouvert.

### 0.1.56 — 20 déc. 2026
- Saisie par lot : les doublons sont contrôlés avant toute écriture au brouillard. Si le lot s’arrête en cours, les pièces déjà placées sont abandonnées.
- Une extourne reprend le tiers de chaque ligne. Une pièce déjà extournée ne peut pas l’être une seconde fois.
- Si la pièce jointe ne peut pas être enregistrée, le brouillard n’est pas accepté.

### 0.1.55 — 20 déc. 2026
- États de suivi : l’âge de la balance âgée et de l’échéancier part de la date d’échéance lorsqu’une échéance ouverte est liée à l’écriture, sinon de la date d’écriture.
- L’échéancier et la balance âgée laissent de côté les remises à zéro de trésorerie. Le grand livre des tiers les garde.
- Saisie assistée : au brouillard, une pièce jointe ou un motif d’absence. Une pièce identique déjà au brouillard ou dans les livres est signalée avant d’être placée une seconde fois.
- Une extourne se prépare au brouillard. Elle n’entre dans les livres qu’après validation.
- La lecture du brouillard et des échéances accepte la session Windows et Android, comme le navigateur.
- Conservé : lettrage des comptes, clôture d’exercice, saisie assistée, codes journaux, reports à-nouveaux, SYCEBNL.

### 0.1.54 — 20 déc. 2026
- Lettrage des comptes : **pré-lettrage** d’un compte du plan. Les codes provisoires restent en minuscules. Le passage en lettrage définitif est un geste séparé. CDF avec CDF, USD avec USD, sans conversion.
- Un écart de règlement dans la même devise, sous le seuil, peut proposer une écriture d’écart sur le compte. Elle n’est enregistrée que si elle est validée.
- Relances : un texte de relance est préparé pour chaque solde ouvert. Rien n’est envoyé, rien n’est lettré.
- Les routes de lettrage des comptes acceptent la session Windows et Android, comme le navigateur.
- Conservé : clôture d’exercice, états de suivi, saisie assistée, codes journaux, reports à-nouveaux, SYCEBNL.

### 0.1.52 — 20 déc. 2026
- Clôture d’exercice : réévaluation des devises. Le solde USD reste en USD. La contrevaleur CDF est comparée au taux d’achat de clôture. L’écart, s’il existe, s’enregistre en CDF, sans conversion.
- Les reports à-nouveaux montrent le projet d’origine et le reprennent à l’ouverture de l’exercice suivant.
- La lecture de clôture accepte la session Windows et Android, comme le navigateur.
- Conservé : états de suivi, lettrage des comptes, relances, saisie assistée, codes journaux, reports à-nouveaux, SYCEBNL.

### 0.1.51 — 20 déc. 2026
- Une ligne sans tiers n’est reprise sur un compte collectif que si un seul tiers actif utilise ce compte. Sinon elle reste hors des soldes de chaque tiers.
- Conservé : états de suivi, lettrage des comptes, relances, saisie assistée, clôture d’exercice, codes journaux, reports à-nouveaux, SYCEBNL.

### 0.1.50 — 20 déc. 2026
- Menu **États de suivi** : grand livre des tiers, balance des tiers, balance âgée, échéancier, justificatif de solde et soldes par projet.
- Les mouvements du tiers ou de son compte collectif sont repris. CDF et USD restent séparés. L’écran n’écrit aucune pièce et ne lettre rien.
- La balance âgée range les montants encore ouverts selon l’âge de la date d’écriture : 0 à 30 jours, 31 à 60, 61 à 90, plus de 90.
- L’échéancier montre les mouvements de tiers encore ouverts et les échéances déjà programmées.
- La synchronisation vers Windows et Android emporte la devise de chaque ligne et le projet.
- Conservé : lettrage des comptes, relances, saisie assistée, clôture d’exercice, codes journaux, reports à-nouveaux, SYCEBNL.

### 0.1.49 — 20 déc. 2026
- Menu **Lettrage des comptes** : lettrage manuel et automatique d’un compte du plan. CDF avec CDF, USD avec USD, sans conversion. Rien n’est lettré tant que les rapprochements cochés ne sont pas validés. Le lettrage des tiers reste dans Auxiliaire.
- Depuis le grand livre, un compte ouvert peut ouvrir ce lettrage.
- Menu **Relances** : soldes encore ouverts des tiers, d’après les mouvements non lettrés du tiers ou de son compte collectif. CDF et USD restent séparés. L’écran n’écrit aucune pièce et ne lettre rien.
- Conservé : saisie assistée, clôture d’exercice, codes journaux, reports à-nouveaux, SYCEBNL.

### 0.1.48 — 20 déc. 2026
- Menu **Saisie assistée** : brouillard, modèles d’écritures, abonnements comptables, saisie par lot, propositions depuis le relevé bancaire.
- Une pièce peut être saisie au brouillard, reprise d’un modèle, générée par un abonnement, importée par lot ou proposée depuis un relevé. Elle n’entre dans les livres qu’après validation, pièce par pièce ou tout le brouillard.
- La validation applique les mêmes contrôles que la saisie. Opérations internes s’enregistre en banque, caisse ou mobile money selon le compte.
- Chaque devise CDF ou USD s’équilibre seule, sans conversion. Les journaux s’affichent ET, ST, OI et OD.
- Conservé : clôture d’exercice, codes journaux, reports à-nouveaux, SYCEBNL.

### 0.1.47 — 20 déc. 2026
- Les journaux réaffichent un **code court** à côté du nom, comme dans Sage 100 : **ET** Entrées de trésorerie, **ST** Sorties de trésorerie, **OI** Opérations internes, **OD** Opérations diverses, **AN** Reports à-nouveaux.
- Les anciens codes VE, AC et TR ne sont plus montrés. Les codes restent internes en base.
- Conservé : clôture d’exercice, reports à-nouveaux, CDF et USD natifs, SYCEBNL.

### 0.1.46 — 20 déc. 2026
- Sur **Clôture d’exercice**, les journaux s’affichent seulement par leur nom : Entrées de trésorerie, Sorties de trésorerie, Opérations internes, Opérations diverses. Les codes internes ne sont plus montrés.
- Conservé : clôture des journaux, assistant de reports à-nouveaux, ouverture de l’exercice suivant, CDF et USD natifs, SYCEBNL.

### 0.1.45 — 20 déc. 2026
- Menu **Clôture d’exercice** : clôture des journaux, assistant de reports à-nouveaux, ouverture de l’exercice suivant avec ces reports. Les journaux affichés sont les quatre portes DINAC, plus Reports à-nouveaux.
- Les reports reprennent les soldes de bilan en CDF et en USD, sans conversion. Une pièce équilibre chaque devise.
- Les charges et les produits ne sont pas reportés. Un résultat non nul est porté au compte SYCEBNL de fin d’exercice, dans la même devise.
- Référentiel SYCEBNL : pas de FEC, pas de liasse française. Le volet Clôture de la saisie reste une pièce de fonds.
- Conservé : pré-lettrage, lettrage automatique, tri des colonnes, bi-devise, Change USD↔CDF.

### 0.1.44 — 19 déc. 2026
- Sur l’**auxiliaire**, le **pré-lettrage** propose un rapprochement provisoire des mouvements ouverts d’un même tiers, en CDF ou en USD, sans conversion.
- Le pré-lettrage reste une proposition visible, distincte du lettrage définitif. Les codes provisoires sont en minuscules.
- Rien n’est lettré ni pré-lettré dans les livres sans action de l’utilisateur.
- Une remise à zéro de trésorerie et sa contrepassation ne sont pas proposées comme rapprochement, sauf si la ligne porte vraiment le tiers.
- Conservé : lettrage automatique, lettrage manuel, écart de règlement, tri des colonnes, bi-devise, Change USD↔CDF.

### 0.1.43 — 19 déc. 2026
- Sur l’**auxiliaire**, le **lettrage automatique** propose de rapprocher les mouvements d’un même tiers quand les montants se compensent, en CDF ou en USD, sans convertir une devise dans l’autre.
- Le lettrage manuel par cases à cocher reste disponible.
- Si un écart de règlement existe dans la même devise, il est montré avec une écriture d’écart proposée. L’écriture n’est enregistrée que si l’utilisateur la valide.
- Aucun mouvement des livres n’est lettré sans action de l’utilisateur. Aucune pièce nouvelle à l’ouverture.
- Conservé : tri des colonnes, montants groupés par devise, Dernières écritures, noms complets des journaux, quatre portes, Sens du règlement, Compte trésorerie, bi-devise, Change USD↔CDF, Clôture.

### 0.1.42 — 19 déc. 2026
- Tri des colonnes de montants : les lignes se groupent d’abord par devise (CDF puis USD, ou l’inverse au second clic), puis le montant natif se trie dans chaque devise.
- Un montant USD n’est plus comparé à un montant CDF comme s’il s’agissait de la même unité. Exemple : **1 000,00 USD** ne passe plus avant **2 300,00 CDF** par le seul nombre.
- Montants toujours affichés en CDF ou USD. Zéro reste **0,00**. Livres inchangés. Aucune nouvelle pièce.
- Conservé : tri des en-têtes depuis 0.1.41, Dernières écritures, noms complets des journaux, quatre portes, Sens du règlement, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture.

### 0.1.41 — 19 déc. 2026
- Sur **Journaux** et sur tous les tableaux web, un clic sur le titre d’une colonne trie les lignes. Un second clic inverse l’ordre.
- Premier clic : texte de A à Z ; montants et dates du plus grand / plus récent au plus petit / plus ancien.
- Montants toujours affichés en CDF ou USD. Zéro reste **0,00**. Totaux en bas de tableau inchangés.
- Grand livre : le solde cumulé est calculé dans l’ordre d’origine, puis la ligne emporte ce solde après le tri.
- Plan comptable : ordre hiérarchique tant qu’aucun titre n’est cliqué.
- Conservé : Dernières écritures déjà triables, noms complets des journaux, quatre portes, Sens du règlement, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture. Livres inchangés. Aucune nouvelle pièce.

### 0.1.40 — 19 déc. 2026
- Les pièces déjà en livres dont le journal était **Opérations diverses** sans mélange d’un virement interne et d’une entrée ou d’une sortie sont reclassées : réception seule → **Entrées de trésorerie** ; sortie seule → **Sorties de trésorerie** ; virement seul → **Opérations internes**.
- Une pièce qui a vraiment un virement interne **et** une entrée ou une sortie reste **Opérations diverses**. Une pièce sans compte de trésorerie, dont une constatation d’échéance, reste **Opérations diverses**.
- Montants, devises, comptes, dates, libellés et numéros de pièce inchangés. Aucune nouvelle pièce. Aucune contrepassation.
- Conservé : refus d’une nouvelle OD incomplète, noms complets des journaux, tri par date et saisie, quatre portes, Sens du règlement, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture.

### 0.1.39 — 19 déc. 2026
- **Opérations diverses** : la pièce doit contenir au moins un virement interne (banque, caisse ou mobile money) et au moins une entrée ou une sortie de fonds. Sinon l’enregistrement est refusé : la pièce n’est pas une opération diverse.
- Une entrée seule reste dans **Entrées de trésorerie**. Une sortie seule reste dans **Sorties de trésorerie**. Un virement seul reste dans **Opérations internes**.
- Conservé : noms complets des journaux à l’écran, tri par date et saisie, quatre portes, Sens du règlement sur Opérations diverses, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture.

### 0.1.38 — 19 déc. 2026
- Sur **Dernières écritures**, **Journaux**, le détail d’une écriture et le **grand livre**, le journal s’affiche sous son nom complet : **Entrées de trésorerie**, **Sorties de trésorerie**, **Opérations internes**, **Opérations diverses**.
- Les codes internes VE, AC, BQ, CA, MM et OD restent en base. L’écran ne montre plus VE, AC, Ventes ni Achats.
- Conservé : tri par date et saisie, en-têtes cliquables, quatre portes, listes de contrepartie filtrées, Sens du règlement sur Opérations diverses, virement origine / destination, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture.

### 0.1.37 — 19 déc. 2026
- **Dernières écritures** : tri par défaut selon la date de pièce, la plus récente d’abord. À date égale, la saisie la plus récente passe en premier.
- Chaque en-tête (Date, Journal, N°, Libellé, Projet, Pièce, Débit, Crédit, Saisi par) est cliquable et inverse ou change l’ordre.
- Conservé : codes journal affichés (VE, OD, BQ, CA, AC), quatre portes, listes de contrepartie filtrées, Sens du règlement sur OD, virement origine / destination, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture.

### 0.1.36 — 19 déc. 2026
- Sur **Entrées de trésorerie**, **Compte de contrepartie** ne propose que les comptes d’entrée utilisables. **702000** n’y figure plus.
- Sur **Sorties de trésorerie**, **Compte à payer** ne propose que les comptes de sortie utilisables. Les produits, dont **702000**, n’y figurent plus.
- Un compte qui serait refusé à l’enregistrement n’apparaît pas dans ces listes.
- Conservé : quatre portes, libellés 0.1.35, Sens du règlement sur OD, virement origine / destination, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture.

### 0.1.35 — 19 déc. 2026
- **Choix des comptes** suit la porte. **Entrées de trésorerie** parle de réception de fonds : compte de contrepartie, montant reçu, comment recevoir. **Sorties de trésorerie** parle de sortie : compte à payer, montant de la sortie, comment payer.
- **Opérations diverses** garde **Sens du règlement** ; les libellés suivent le sens choisi. **Opérations internes** reste le virement origine / destination.
- Conservé : quatre portes, Compte trésorerie, ajout de ligne, bi-devise, Change USD↔CDF, Clôture, garde trésorerie, fonds projet.

### 0.1.34 — 19 déc. 2026
- **Sens du règlement** reste seulement sur **Opérations diverses**. **Entrées de trésorerie** fixe la réception de fonds. **Sorties de trésorerie** fixe le paiement. **Opérations internes** garde le virement origine / destination.
- Sous le formulaire de chaque porte, **Change USD↔CDF** et **Clôture** reviennent repliés, comme en 0.1.31. Ce ne sont pas des portes d’entrée. Les quatre libellés de portes restent.
- Conservé : quatre portes, Compte trésorerie, ajout de ligne, bi-devise, garde trésorerie, fonds projet.

### 0.1.33 — 19 déc. 2026
- Les quatre portes de saisie : **Entrées de trésorerie**, **Sorties de trésorerie**, **Opérations internes**, **Opérations diverses**. Le journal choisi ouvre la pièce, sans second choix de porte.
- **Opérations internes** : fonds qui tournent dans la même organisation. L’écran demande un compte trésorerie d’origine et un compte trésorerie de destination.
- **Opérations diverses** : peut impliquer une entrée, une sortie et une opération de trésorerie interne.
- **Entrées de trésorerie** et **Sorties de trésorerie** restent les journaux des fonds qui entrent et qui sortent. Les taux achat USD et vente USD ne changent pas.
- Conservé : Compte trésorerie, ajout de ligne, bi-devise, garde trésorerie, fonds projet.

### 0.1.32 — 19 déc. 2026
- Sur la saisie, **AC — Achats** s’affiche **Sorties de trésorerie** et **VE — Ventes** s’affiche **Entrées de trésorerie**. Trésorerie et OD — Opérations diverses restent.
- Les textes d’aide de ces journaux disent Sorties de trésorerie ou Entrées de trésorerie. Les codes AC et VE restent en base. Les taux achat USD et vente USD ne changent pas.
- Conservé : quatre journaux, Compte trésorerie, ajout de ligne, bi-devise, garde trésorerie, fonds projet.

### 0.1.31 — 19 déc. 2026
- Sur le choix des comptes, le champ s’appelle **Compte trésorerie**. La liste des comptes reste caisse, banque ou mobile money.
- Conservé : quatre journaux 0.1.30, lignes ajoutées sans liste Devise, bi-devise, solde après, garde trésorerie, fonds projet.

### 0.1.30 — 19 déc. 2026
- La saisie part de quatre journaux : **AC Achats**, **VE Ventes**, **Trésorerie**, **OD Opérations diverses**.
- Banque, caisse et mobile money s’appellent seulement **Trésorerie**. Dans ce journal, le compte reste caisse, banque ou mobile money.
- Conservé : lignes ajoutées sans liste Devise (0.1.29), ajouter une ligne des deux côtés, bi-devise, solde après, garde trésorerie, fonds projet.

### 0.1.29 — 19 déc. 2026
- Sous les lignes ajoutées (autre bénéficiaire, autre source), plus de liste **Devise**.
- Ces lignes suivent **Devise de l’obligation** et **Comment régler** (même devise, l’autre devise, ou mixte CDF + USD).
- Conservé : ajouter une ligne des deux côtés 0.1.28, saisie conservée, lignes vides, écart affiché, choix des comptes, bi-devise, solde après, garde trésorerie, fonds projet.

### 0.1.28 — 19 déc. 2026
- **Ajouter une ligne** ajoute les deux côtés : un autre bénéficiaire sous le compte à régler, une autre source de fonds sous la caisse, banque ou mobile money.
- Les données déjà saisies restent. Une ligne vide ne bloque pas l’enregistrement si la pièce est déjà équilibrée.
- L’enregistrement est permis dès que l’équilibre est constaté après saisie des montants.
- Conservé : choix des comptes 0.1.27, écart affiché, journal 0.1.25, bi-devise, solde après, garde trésorerie par compte, fonds projet.

### 0.1.27 — 19 déc. 2026
- **Ajouter une ligne** conserve comptes, devises, montants, libellé, date, axes et le reste de la pièce.
- La nouvelle ligne s’ajoute avec seulement la source suivante, sans effacer la saisie.
- À côté de **Non équilibrée**, le montant manquant s’affiche avec la devise (crédit ou débit manquant). Totaux égaux : **Équilibrée**.
- Sur **Saisie d’écritures**, plus de volets **Paiement**, **Encaissement**, **OD**, **Ligne unique** ni **Multi-lignes**. Restent **Choix des comptes**, **Change USD↔CDF** et **Clôture**. Paiement et encaissement se saisissent dans le même volet Choix des comptes (sens sortie ou réception de fonds).
- Le choix des comptes s’ouvre en une contrepartie et une trésorerie. **Ajouter une ligne** conserve la saisie. Le moteur OD / ligne unique / multi-lignes reste utilisé en interne.
- Conservé : journal 0.1.25, bi-devise, solde après, garde trésorerie par compte, fonds projet.

### 0.1.26 — 19 déc. 2026
- Paiement et encaissement s’ouvrent en **ligne unique**, sans changer de formulaire.
- Bouton **Ajouter une ligne** : la même saisie passe en multi-lignes, pour une autre source de fonds (banque et caisse).
- Conservé : journal 0.1.25, échéances 0.1.24, bi-devise, équilibre par devise, taux lecture seule, solde après, garde trésorerie par compte, fonds projet.

### 0.1.25 — 19 déc. 2026
- Sur **Saisie d’écritures**, plus de rangée **Saisie dans** le journal. Le journal choisi ordonne directement le formulaire.
- Paiement, encaissement, change, OD, clôture, ligne unique et multi-lignes restent disponibles sous le journal.
- Conservé : échéances 0.1.24, bi-devise, solde après enregistrement, garde trésorerie.

### 0.1.24 — 19 déc. 2026
- Intérêt seulement pour un emprunt ou un prêt. Salaire, abonnement, fournisseur : principal et pénalité de retard, sans intérêt inventé.
- Lignes budgétisées 611 / 641 / 601 : liaison à une échéance, puis même suivi (rappel, dû, retard) et mention au bilan.
- Porter au bilan : une seule pièce par échéance, même en cas de double envoi.
- Conservé : saisie Sage par journal 0.1.23, échéances 0.1.22, bi-devise, solde après enregistrement, garde trésorerie.

### 0.1.23 — 19 déc. 2026
- Le **journal** (AC, BQ, CA, MM, OD, VE) ouvre la pièce. Plus de bloc séparé **Porte d’entrée** (Opérations mixtes / Opérations internes).
- Dans le journal choisi : paiement, encaissement, change USD↔CDF, OD, clôture, ligne unique et multi-lignes.
- CA, BQ, MM : trésorerie de ce journal. AC, VE : achats et ventes. OD : opérations internes.
- Conservé : bi-devise native, devise de la pièce, taux en lecture seule, disponible et solde après, garde trésorerie, fonds projet, échéances 0.1.22.

### 0.1.22 — 19 déc. 2026
- Écran **Échéances et retards** : programmer emprunt / prêt (ex. 101000 / 161000), abonnement, salaire, fournisseur — échéance, rappel, avec ou sans intérêt.
- Principal, intérêts et pénalités restent séparés. Comptes du plan uniquement. Aucune pénalité inventée.
- Écriture seulement quand c’est dû (**Porter au bilan**). Avant l’échéance : suivi et rappel, pas de pièce.
- Même suivi pour les salaires RH et les lignes budgétisées 611 / 641 / 601.
- Conservé : bi-devise, solde après enregistrement, garde trésorerie 0.1.21.

### 0.1.21 — 19 déc. 2026
- Avant **Enregistrer**, chaque compte de la pièce affiche le **solde actuel** et le **solde après enregistrement**, en CDF et en USD (0,00 si zéro), comme le disponible après opération.
- Trésorerie (caisse, banque, mobile money) : libellés conservés **Disponible actuel** / **Après opération**. Une sortie qui rendrait le solde de cette devise négatif est refusée à l’enregistrement, même si le compte part de 0.
- Charge, produit, tiers ou fonds : le solde est montré ; un solde à zéro **n’est pas** bloqué comme une caisse. Ces comptes n’envoient pas d’argent depuis un disponible.
- Conservé : bi-devise 0.1.20 (plan sans devise collée), procédures, taux en lecture seule.

### 0.1.20 — 19 déc. 2026
- Listes de comptes : **numéro — libellé**, sans coller `(CDF)` / `(USD)` / `MULTI` au nom.
- Un numéro porte CDF et USD. La **devise de la pièce / de la ligne** décide. Ligne unique : la devise de la somme s’applique aux deux comptes.
- Conservé : équilibre natif CDF et USD, plan centralisé, change seulement à la conversion, procédures 0.1.19.

### 0.1.19 — 19 déc. 2026
- Avant **Enregistrer**, la saisie affiche le **disponible actuel** et le **disponible après opération**, en CDF et en USD (0,00 si zéro).
- Visible sur opérations mixtes (paiement, encaissement, change), ligne unique et multi-lignes dès qu’un compte de trésorerie est choisi.
- Libellés des portes : **Opérations mixtes** (ex-Règlement des fonds) et **Opérations internes** (ex-Autre pièce). Mêmes portes, mêmes moteurs.
- Conservé : parcours 0.1.18, moteurs, plan, taux en lecture seule, fonds, tableau 0.1.16.

### 0.1.18 — 19 déc. 2026
- **Règlement des fonds** devient la porte d’entrée : paiements et réceptions (débiteurs et créditeurs). Le change USD↔CDF en fait partie.
- Ligne unique et multi-lignes restent des formes de pièce, sous **Autre pièce** (OD, clôture), pas des portes séparées du règlement.
- Parcours habituel : paiement ou encaissement dans la même devise. Autre devise, mixte et change seulement si la pièce l’exige.
- Procédures conservées : fonds, salaires, fournisseurs, règlement croisé CDF/USD, OD, clôture. Taux en lecture seule, plan, équilibre natif.
- Conservé : tableau Dernières écritures 0.1.16, groupes 0.1.17, login Gmail / UNESCO.

### 0.1.17 — 19 déc. 2026
- Formulaire **Nouvelle écriture** regroupé : Pièce, Axes, Mode de saisie, puis comptes / somme / taux selon le mode.
- Aide courte en tête ; rappel SYCEBNL disponible sans encombrer. Taux toujours en lecture seule.
- Conservé : tableau Dernières écritures 0.1.16, règlements croisés, login Gmail / UNESCO, plan, fonds.

### 0.1.16 — 19 déc. 2026
- Liste **Dernières écritures** : dates JJ/MM/AAAA, colonnes stables, libellés et pièces trop longs en ellipse (texte complet au survol).
- Montants toujours avec **CDF** ou **USD** sur la même ligne ; pièce mixte = totaux natifs CDF et USD séparés (plus d’addition CDF+USD étiquetée CDF).
- Contrepassation signalée ; clic ligne → détail des lignes ; projet, pièce et saisi par conservés.
- Conservé : règlements croisés 0.1.15, login Gmail / UNESCO, écarts 0.1.14, plan comptable.

### 0.1.15 — 19 déc. 2026
- Règlement de **tout paiement ou encaissement** (salaires, fournisseurs, charges, ventes…) en CDF, en USD ou mixte, au **taux direction** fixé par l’ordonnateur.
- Une seule pièce, un seul compte de caisse ou banque. Pas de gain 776 / perte 676.
- Positions 478100 / 478200 **du plan comptable** dans la même pièce pour que le bilan reste Actif = Passif en CDF **et** en USD.
- Paiement, encaissement, conversion et règlement : uniquement des comptes existants du plan centralisé. Compte absent → refus.
- Taux direction distinct (repli = taux d’achat). Soldes de trésorerie affichés par devise.
- Conservé : UNESCO / Gmail, écarts 0.1.14, canal journal unique, équilibre natif.

### 0.1.14 — 19 déc. 2026
- Écarts historiques : rattachement des 4 lignes sans axe au projet PRJ-DN03 ; contrepassation journal de la quote-part 702 orpheline (115 000 000 CDF) après annulation des charges, pour solde d’exploitation nul et emplois–ressources = fonds projets.
- Garde-fous : axe projet obligatoire ; 702 uniquement avec 462/463/464 ; extourne 702 si les charges sont contrepassées ; contrôles de recoupement bloquent export / impression / validation d’état.
- Plan comptable : toute écriture n’utilise que des comptes existants du plan (saisie, sync, OD auto, correction historique). Pas de compte fantôme ni de solde hors plan.
- Conservé : connexion Gmail / UNESCO 0.1.13, équilibre bi-devises, états 0.1.12, canal journal unique.

### 0.1.13 — 19 déc. 2026
- Connexion / inscription : choix **Gmail** (Google) ou **UNESCO** (code secret envoyé à `@unesco.org`), puis validation Ordonnateur. Restaure le flux SV-61 écrasé par les builds 0.1.10–0.1.12 (lignées divergentes sans l’UI OTP).
- Conservé : équilibre bi-devises 0.1.11 et états projet 0.1.12.

### 0.1.12 — 19 déc. 2026
- États projet : même source (exercice, dates, projet) pour Balance, bilan, emplois–ressources, exploitation, réconciliation de trésorerie et fonds projets.
- Colonnes **CDF** et **USD** natives sur emplois–ressources, exploitation, réconciliation et fonds projets ; plus de total tout-CDF qui masque les 300 000 USD.
- Contrôles visibles : résultat d’exploitation = résultat du bilan ; ressources ER = fonds reçus ; trésorerie bilan = clôture reco ; alerte si écart.
- Solde d’exploitation non nul : détail des charges / ressources (dont 702 orpheline), pas un chiffre isolé.
- Fonds reçus ER : 101 et 165 inclus, pour recouper les dépôts UNESCO en USD.
- Canal unique : toute écriture future passe par Saisie d’écritures (et le sync hors ligne de cette même saisie, y compris Windows / Android). Portes fermées côté serveur : reçu de fonds, avance / retour logisticien, remise caisse, reset trésorerie, clôture 162/165, comptabilisation RH. Scripts et patch SQL de migration 701→462 ne postent plus. Le moteur refuse tout appel sans canal journal.
- Bilan : position de clôture à la date de fin, y compris les soldes d’ouverture si le filtre commence plus tard.
- Contrôle exploitation / bilan : hors amortissements et dépréciations (68/69), comme le compte d’exploitation.
- Export CDR : même filtre projet que l’écran. Exécution budgétaire : décaissements USD nets de la hausse des dettes USD.

### 0.1.11 — 19 déc. 2026
- Saisie : chaque devise native doit équilibrer (débit USD = crédit USD, idem CDF). Une pièce mixte dont seul le contrevaleur CDF équilibre est refusée.
- Plus de conversion automatique USD→CDF à la saisie (ex. compte 521000). Un dépôt USD va sur le solde USD de la trésorerie, crédit ressource USD.
- Conversion uniquement par écriture de change (taux admin achat / vente) : **une seule pièce**, 4 lignes (sortie trésorerie devise cédée, entrée trésorerie devise reçue, position 478100 USD, position 478200 CDF) ; 5ᵉ ligne 776000 / 676000 dans la même pièce si écart de taux.
- Bilan : Actif = Passif en CDF **et** en USD ; alerte si l’une des deux colonnes diverge.
- Correction des dépôts UNESCO 100 000 + 200 000 USD (contrepassation puis resaisie native).

### 0.1.10 — 19 déc. 2026
- Tag : `web-v0.1.10` → `88762fa`
- Branche : `cursor/dinac-restore-all-0110-ea59`
- Restaure le bilan USD 0.1.9, les montants Sage / devises 0.1.8, et le garde-fou fonds projet 0.1.4.
- Fusion des deux lignées divergentes (0.1.9 devises et 0.1.4 fonds) qui avaient provoqué le rollback du matin.

### 0.1.9 — 19 déc. 2026 00:06 (Africa/Lubumbashi)
- Tag : `web-v0.1.9` → `64ee88b`
- Branche : `cursor/dinac-bilan-usd-align-c07e`
- Bilan : soldes USD natifs alignés sur la Balance, y compris hors trésorerie (ex. 16500 = 300 000,00 USD).
- Écrasée ensuite par le deploy 0.1.4 (lignée fonds), puis rétablie dans 0.1.10.

### 0.1.8 — 18 déc. 2026 23:51
- Tag : `web-v0.1.8` → `1237342`
- Branche : `cursor/dinac-montants-sage-1f1f`
- Montants style Sage : `0,00` (plus de tiret) ; devise **CDF** ou **USD** à côté de chaque montant visible ou saisi.

### 0.1.7 — 18 déc. 2026 23:48
- Tag : `web-v0.1.7` → `ac35340`
- Même lignée que 0.1.8.
- Première passe : zéros `0,00` sur Balance et bilan.

### 0.1.6 — 18 déc. 2026 23:37
- Tag : `web-v0.1.6` → `2e5413e`
- Branche : `cursor/dinac-bilan-bi-devises-7f3b`
- Bilan bi-devises : colonnes CDF | USD natives sur la trésorerie, sans contrevaleur fictive.

### 0.1.5 — 18 déc. 2026 23:22
- Tag : `web-v0.1.5` → `f3bf51e`
- Branche : `cursor/dinac-sous-comptes-devises-2764`
- Trésorerie : un numéro de compte, deux soldes CDF et USD (pas de sous-comptes).
- Balance : pivot CDF | USD.

### 0.1.4 — 19 déc. 2026 00:23 (deploy) puis rollback live le 19 matin
- Tag : `web-v0.1.4` → `35bb775`
- Branche : `cursor/dinac-fonds-projet-garde-29fa`
- Fonds projet : disponibles jamais négatifs ; validation bloquée si utilisés > décaissés (reçus) ; fonds propres = reçus.
- Ce numéro a été servi le matin du 19 déc. à la place de 0.1.9, car les deux lignées n’étaient pas fusionnées.

### 0.1.3 — 18 déc. 2026 22:12
- Tag : `web-v0.1.3` → `f94f06a`
- Branche : `cursor/dinac-align-sycebnl-officiel-4912`
- SYCEBNL officiel : notes App. 21, engagement App. 22, clôture 162/165.

### 0.1.2 — 18 déc. 2026 21:41
- Tag : `web-v0.1.2` → `f109a42`
- Alignement plan et états sur App. 8/21/22 (162/462/702).

### 0.1.1 — 18 déc. 2026 21:28
- Tag : `web-v0.1.1` → `84c2221`
- Branche : `cursor/dinac-p0-sycebnl-4ac8`
- P0 audit : rapprochement trésorerie et date hors exercice.

---

## Windows (client Electron)

Installateurs locaux : `dinac-desktop/release/`. GitHub Releases publiques s’arrêtent à **v0.1.16**.

### 0.1.116 — 25 déc. 2026
- Le smoke local n’utilise plus un mot de passe live par défaut. Il parle au serveur local.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.115 — 25 déc. 2026
- Le login démo réaffiche les logins et les mots de passe du seed local. Aucun mot de passe du live n’est montré.
- Le tableau de bord compte les écritures qui ont une pièce, un fichier ou un motif d’absence.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.114 — 25 déc. 2026
- En local, l’écran dit « Connecté au serveur local ». Le premier démarrage non empaqueté pointe vers le serveur local.
- Le login démo n’affiche plus de mot de passe. La colonne Pièce des journaux reste renseignée lorsque la pièce existe.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.113 — 25 déc. 2026
- Même plan que le web 0.1.143 : CSV en 0,00, engagement visible sur le budget, réconciliation caisse 571 et mobile money 552 déjà présente. Le bilan légal reprend le cours reçu à la synchronisation.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.112 — 25 déc. 2026
- Même plan que le web 0.1.142 : bilans observables, bilan légal, export complet, conversion USD/CDF, clôture 163/164/463/464, engagement USD et CDF, caisse 571 et mobile money 552.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.111 — 25 déc. 2026
- Même clarté que le web 0.1.140 : le plan, la réception de fonds et le règlement se choisissent par le nom du compte. Le libellé officiel et le numéro restent affichés. Les comptes retenus et le verrou ne changent pas.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.110 — 25 déc. 2026
- Même correction que le web 0.1.139 : le règlement d’une créance ou d’une dette en USD isole l’écart de cours sur `676000` ou `776000`. `656` et `756` restent fermés. Le verrou de l’annexe reste en place.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.109 — 25 déc. 2026
- Même verrou que le web 0.1.138 : création, saisie et change limités à l’annexe SYCEBNL. `656` et `756` restent fermés. `676000` et `776000` restent réservés à la clôture et au règlement d’emprunt ou de prêt.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.108 — 25 déc. 2026
- Même correction que le web 0.1.137 : le règlement d’un emprunt ou d’un prêt en USD isole l’écart de cours sur `676000` ou `776000`. Le règlement commercial reste inchangé.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.107 — 25 déc. 2026
- Même correction que le web 0.1.136 : `478100` et `478200` retirés, change et clôture selon l’Acte et le chapitre 22.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.106 — 25 déc. 2026
- Même correction que le web 0.1.135 : équilibre natif CDF et USD, change séparé au taux direction, pas de conversion automatique. `478100` et `478200` restent faute de compte officiel pour cet équilibre.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.105 — 25 déc. 2026
- Même normalisation que le web 0.1.134 : fonds de projet sur `162` à `164` et `462` à `464`, plus de positions `478100` / `478200`, change sur la trésorerie avec `676` / `776`.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.104 — 25 déc. 2026
- Même correction des correspondances que le web 0.1.133 : pas de report de `701000` vers `462000`, ni de `751000` vers `707000`, ni des positions `478100` / `478200` vers `478600` / `479700`.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.103 — 25 déc. 2026
- Même verrou et même harmonisation du plan SYCEBNL que le web 0.1.132. Une nouvelle saisie locale est reportée vers le compte officiel. Les écritures déjà postées restent lisibles.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.102 — 24 déc. 2026
- Même séparation des jumeaux que le web : le compte démo reste en exercice, sans limite de sessions. Un compte réel choisit le jumeau démo ou le jumeau réel.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.101 — 24 déc. 2026
- La saisie ne présélectionne plus un fonds unique. Un fonds d’exercice n’est plus proposé dans le livre réel.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.100 — 24 déc. 2026
- La connexion déclare le livre. Un compte réel voit « S’exercer en démo » et « Écritures réelles ». Un compte démo reste en exercice.
- Sans livre déclaré, le serveur n’écrit que dans le livre d’exercice. Les libellés des boutons sont conservés.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.99 — 24 déc. 2026
- Même choix de livre que le web : pastille du livre, « S’exercer en démo » et « Écritures réelles » pour un compte réel. Un compte démo reste en exercice.
- Le changement de livre envoie la file locale, puis recharge les données du livre choisi. Hors ligne, le livre ne change pas.
- Sources seulement. Installateur non publié. `main` n’est pas fusionné.

### 0.1.98 — 22 déc. 2026
- Paramètres → Projets : formulaire Nouveau projet, quatre dates (ouverture, début de préparation, début d’exécution, fin), bailleurs. Fonds reçus, utilisés et disponibles en USD puis CDF, montants 0,00 avec la devise.
- Engagement avant fonds : projet, devise USD puis CDF, plafond, base Somme décidée ou Facture bailleur impayée, motif obligatoire.
- Clôture de projet : lire les soldes sans confirmer. La confirmation reprend la phrase du web. Distincte de la clôture d’exercice.
- Budget prévisionnel : une ligne de dépense indique Préparation ou Exécution.
- Paramètres RH et RH — paiements des salaires : Ajouter le personnel, fonction libre, affectation au projet. L’Auxiliaire ne propose plus le type agent.
- États financiers : le bouton s’appelle Export exécution CSV.
- Saisie : une sortie est refusée au-delà des fonds natifs de la même devise. USD et CDF restent séparés, sans équivalent CDF.
- En-tête : si 2025 et 2026 sont ouverts, l’exercice courant est 2026, comme le web.
- Budget prévisionnel : panneau Part des bailleurs. Chaque bailleur sauf le dernier reçoit un montant. Seul le dernier reçoit le reste, dans la même devise.
- Sources alignées sur le web 0.1.119 pour ces gestes. Installateur non publié. `main` n’est pas fusionné. Rien n’est déployé.

### 0.1.94 — 21 déc. 2026
- Achats à crédit : la date d’échéance est obligatoire, avec le fournisseur, le projet et la ligne budgétaire de dépense. Elle part au suivi des paiements.
- Échéances et retards : un achat déjà présent sans date reste visible, avec « Échéance à préciser ». Aucune date n’est inventée. Une échéance payée ou soldée sort des retards.
- Aligné sur le web 0.1.99. Le titre Saisie des écritures est conservé. Rien n’est publié.

### 0.1.93 — 21 déc. 2026
- Regroupe les apps 0.1.92 (bailleurs, projets affectés hors administrateur) et le budget : USD puis CDF, formulaire sans code de compte. Le serveur pose le compte. Une ligne sans type reste lisible par son libellé.
- Aligné sur le web 0.1.98. Le titre Saisie des écritures est conservé. Rien n’est publié.

### 0.1.92 — 21 déc. 2026
- Paramètres → Bailleurs : créer, modifier et lister les bailleurs lorsque le poste est en ligne. DINAC figure parmi les bailleurs. Les fonds propres passent par BAIL-DINAC.
- Paramètres → Projets : rattacher un ou plusieurs bailleurs à un projet. Un projet actif sans bailleur n’est pas opérationnel.
- Saisie des écritures : le choix du projet propose ses bailleurs. S’il n’y en a qu’un, il est prérempli. BAIL-UNESCO n’est plus prérempli pour tous les projets.
- Aligné sur le web 0.1.97. Le filtre des projets affectés et le titre Saisie des écritures sont conservés. CDF et USD restent séparés.

### 0.1.91 — 21 déc. 2026
- Hors ligne, tout rôle sauf l’administrateur ne garde que les projets affectés. Sans affectation, aucun projet ne reste dans le cache local.
- Aligné sur le web 0.1.96. Le titre Saisie des écritures est conservé. CDF et USD restent séparés.

### 0.1.90 — 21 déc. 2026
- Le Lecteur ne garde, hors ligne, que les projets qui lui sont affectés. Sans affectation, aucun projet ne reste dans le cache local.
- Aligné sur le web 0.1.95. CDF et USD restent séparés.

### 0.1.89 — 21 déc. 2026
- Porte Entrée : la liste ne garde que les lignes de ressources du projet. Les lignes de dépenses et QPAD restent hors de cette porte.
- Le menu, le titre, l’aide et les messages affichent **Saisie des écritures**. Les portes restent les mêmes. L’identifiant interne `saisie-assistee` est conservé.
- Aligné sur le web 0.1.94. CDF et USD restent séparés.

### 0.1.88 — 21 déc. 2026
- Saisie assistée : après le choix du projet, la liste propose les lignes actives de ce projet.
- Porte Entrée : si la contrepartie est un compte de fonds ou de subvention, seules les lignes de ressources du projet sont proposées. Les autres portes et les achats à crédit gardent toutes les lignes actives.
- Aligné sur le web 0.1.93. CDF et USD restent séparés.

### 0.1.87 — 21 déc. 2026
- Saisie assistée : **Achats à crédit** est placé à côté des portes. Charge ou immobilisation contre fournisseur, sans trésorerie. Projet et ligne budgétaire obligatoires. CDF et USD restent séparés.
- Aligné sur le web 0.1.92. CDF et USD restent séparés.

### 0.1.86 — 21 déc. 2026
- Auxiliaire : le code d’un nouveau tiers est automatique et progressif, séparé pour chaque type. Les fiches déjà enregistrées ne sont pas renumérotées.
- Aligné sur le web 0.1.91. CDF et USD restent séparés.

### 0.1.85 — 21 déc. 2026
- Paiement : la liste montre les fournisseurs enregistrés dans l’auxiliaire tiers. Un nom occasionnel peut figurer sur la pièce sans fiche permanente.
- Saisie assistée : portes Entrée, Sortie, Diverses et Report. La porte filtre les comptes et le parcours.
- Exécution budgétaire : une ligne inactive reste visible dès qu’elle porte des écritures.
- Aligné sur le web 0.1.90. CDF et USD restent séparés.

### 0.1.84 — 21 déc. 2026
- Saisie assistée : portes Entrée, Sortie, Diverses et Report. La porte filtre les comptes et le parcours.
- Exécution budgétaire : une ligne inactive reste visible dès qu’elle porte des écritures.
- Aligné sur le web 0.1.89. CDF et USD restent séparés.

### 0.1.82 — 21 déc. 2026
- Fonds projet : la quote-part 702 ne diminue plus les fonds reçus. Les disponibles restent reçus − utilisés.
- Aligné sur le web 0.1.87. CDF et USD restent séparés.

### 0.1.81 — 21 déc. 2026
- Exécution budgétaire : le réalisé USD s’affiche à côté du réalisé CDF.
- Fonds projet : les gains de change ne sont plus comptés dans les fonds reçus.
- Aligné sur le web 0.1.86. CDF et USD restent séparés.

### 0.1.80 — 21 déc. 2026
- Saisie : la ligne budgétaire est obligatoire, comme le projet. Le libellé reste manuel. Un dépassement alerte sans bloquer.
- Budget et exécution : chaque projet a son budget. Le réalisé suit le projet et la ligne.

### 0.1.64 — 20 déc. 2026
- Grand livre, balance et états : filtres projet, fonds et bailleur. Les colonnes N−1 des états suivent le même filtre.

### 0.1.26 — 19 déc. 2026 00:47
- Tag source : `windows-v0.1.26` → `1f85743`
- Branche : `cursor/dinac-fonds-apps-parity-29fa`
- Garde-fou fonds projet hors ligne ; écran Projets (fonds) ; Balance CDF / USD.
- EXE local : `DINAC-Comptable-Setup-0.1.26.exe`. Release GitHub **non publiée** (`gh` non authentifié).

### 0.1.25 — 16 déc. 2026
- Tag : `windows-v0.1.25` → `3ab2015` — Guide/FAQ Aide + droits hors ligne.

### 0.1.24 — 16 déc. 2026
- Tag : `windows-v0.1.24` → `f9a990c` — menu natif Electron en français.

### 0.1.23 — 16 déc. 2026
- Tag : `windows-v0.1.23` → `91daae8` — menus et design alignés sur le web.

### 0.1.22 — 15 déc. 2026
- Tag : `windows-v0.1.22` → `8684bd6` — anti double-clic login / sync / plan / écriture.

### 0.1.21 — 15 déc. 2026
- Tag : `windows-v0.1.21` → `37abe65` — RH, paiements de salaires.

### 0.1.20 — 15 déc. 2026
- Tag : `windows-v0.1.20` → `5edbebf` — multi-devises USD/CDF + somme unique.

### 0.1.19 — 15 déc. 2026
- Tag : `windows-v0.1.19` → `cfe9f42` — saisie d’écriture, une somme unique.

### 0.1.18 — 15 déc. 2026
- Tag : `windows-v0.1.18` → `7c2ab1a` — Modifier / Supprimer un compte, sync delete.

### 0.1.17 — 15 déc. 2026
- Tag : `windows-v0.1.17` → `20ad770` — doublon de numéro avant Ajouter.

### 0.1.16 — 14 déc. 2026
- Tag source : `windows-v0.1.16` → `7984ece`
- Dernière Release GitHub publique : `v0.1.16` (installeur), taguée sur `main` README.

Versions Windows 0.1.3 à 0.1.15 : Releases GitHub `v0.1.3` … `v0.1.15`, toutes taguées sur `main` (`d61b700`).

---

## Android

Dépôt Releases : `stickrdc-paulin/dinac-comptable-android`. Dernière Release publique : **v0.1.16**.

### 0.1.116 — 25 déc. 2026
- Le smoke Android n’utilise plus un mot de passe live par défaut. Il parle au serveur local.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.115 — 25 déc. 2026
- Le login démo réaffiche les logins et les mots de passe du seed local. Aucun mot de passe du live n’est montré.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.114 — 25 déc. 2026
- En local, l’écran dit « Connecté au serveur local ». Le premier démarrage sur le serveur Vite local pointe vers l’API locale.
- Le login démo n’affiche plus de mot de passe. La colonne Pièce des journaux reste renseignée lorsque la pièce existe.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.113 — 25 déc. 2026
- Même plan que le web 0.1.143 : tableau complet de réconciliation de trésorerie, engagement visible sur le budget, CSV du référentiel en 0,00. Le bilan légal reprend le cours reçu à la synchronisation. L’URL API saisie est enregistrée avant le contrôle de connexion.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.112 — 25 déc. 2026
- Même plan que le web 0.1.142 : bilans observables, bilan légal, conversion USD/CDF, clôture 163/164/463/464, engagement USD et CDF, écart de bilan en CDF.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.111 — 25 déc. 2026
- Même clarté que le web 0.1.140 : le plan, la réception de fonds et le règlement se choisissent par le nom du compte. Le libellé officiel et le numéro restent affichés. Les comptes retenus et le verrou ne changent pas.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.110 — 25 déc. 2026
- Même correction que le web 0.1.139 : le règlement d’une créance ou d’une dette en USD isole l’écart de cours sur `676000` ou `776000`. `656` et `756` restent fermés. Le verrou de l’annexe reste en place.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.109 — 25 déc. 2026
- Même verrou que le web 0.1.138 : création, saisie et change limités à l’annexe SYCEBNL. `656` et `756` restent fermés. `676000` et `776000` restent réservés à la clôture et au règlement d’emprunt ou de prêt.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.108 — 25 déc. 2026
- Même correction que le web 0.1.137 : le règlement d’un emprunt ou d’un prêt en USD isole l’écart de cours sur `676000` ou `776000`. Le règlement commercial reste inchangé.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.107 — 25 déc. 2026
- Même correction que le web 0.1.136 : `478100` et `478200` retirés, change et clôture selon l’Acte et le chapitre 22.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.106 — 25 déc. 2026
- Même correction que le web 0.1.135 : équilibre natif CDF et USD, change séparé au taux direction, pas de conversion automatique. `478100` et `478200` restent faute de compte officiel pour cet équilibre.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.105 — 25 déc. 2026
- Même normalisation que le web 0.1.134 : fonds de projet sur `162` à `164` et `462` à `464`, plus de positions `478100` / `478200`, change sur la trésorerie avec `676` / `776`.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.104 — 25 déc. 2026
- Même correction des correspondances que le web 0.1.133 : pas de report de `701000` vers `462000`, ni de `751000` vers `707000`, ni des positions `478100` / `478200` vers `478600` / `479700`.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.103 — 25 déc. 2026
- Même verrou et même harmonisation du plan SYCEBNL que le web 0.1.132. Une nouvelle saisie locale est reportée vers le compte officiel. Les écritures déjà postées restent lisibles.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.102 — 24 déc. 2026
- Même séparation des jumeaux que le web : le compte démo reste en exercice, sans limite de sessions. Un compte réel choisit le jumeau démo ou le jumeau réel.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.101 — 24 déc. 2026
- La saisie ne présélectionne plus un fonds unique. Un fonds d’exercice n’est plus proposé dans le livre réel.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.100 — 24 déc. 2026
- La connexion déclare le livre. Un compte réel voit « S’exercer en démo » et « Écritures réelles ». Un compte démo reste en exercice.
- Sans livre déclaré, le serveur n’écrit que dans le livre d’exercice. Les libellés des boutons sont conservés.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.99 — 24 déc. 2026
- Même choix de livre que le web : pastille du livre, « S’exercer en démo » et « Écritures réelles » pour un compte réel. Un compte démo reste en exercice.
- Le changement de livre envoie la file locale, puis recharge les données du livre choisi. Hors ligne, le livre ne change pas.
- Sources seulement. APK non publié. `main` n’est pas fusionné.

### 0.1.98 — 22 déc. 2026
- Paramètres → Projets : formulaire Nouveau projet, quatre dates, bailleurs. Fonds en USD puis CDF, montants 0,00 avec la devise.
- Engagement avant fonds et clôture de projet, même vocabulaire que le web. Lire les soldes ne confirme pas la clôture.
- Budget prévisionnel : phase Préparation ou Exécution sur chaque dépense. Export exécution CSV.
- Paramètres RH et RH — paiements des salaires : Ajouter le personnel. L’Auxiliaire ne propose plus le type agent.
- Saisie : une sortie est refusée au-delà des fonds natifs de la même devise. USD et CDF restent séparés, sans équivalent CDF.
- En-tête : si 2025 et 2026 sont ouverts, l’exercice courant est 2026, comme le web.
- Budget prévisionnel : panneau Part des bailleurs. Chaque bailleur sauf le dernier reçoit un montant. Seul le dernier reçoit le reste, dans la même devise.
- Sources alignées sur le web 0.1.119 pour ces gestes. APK non publié. `main` n’est pas fusionné. Rien n’est déployé.

### 0.1.94 — 21 déc. 2026
- Achats à crédit : la date d’échéance est obligatoire, avec le fournisseur, le projet et la ligne budgétaire de dépense. Elle part au suivi des paiements.
- Échéances et retards : un achat déjà présent sans date reste visible, avec « Échéance à préciser ». Aucune date n’est inventée. Une échéance payée ou soldée sort des retards.
- Aligné sur le web 0.1.99. Le titre Saisie des écritures est conservé. Rien n’est publié.

### 0.1.93 — 21 déc. 2026
- Regroupe les apps 0.1.92 (bailleurs, projets affectés hors administrateur) et le budget : USD puis CDF, formulaire sans code de compte. Le serveur pose le compte. Une ligne sans type reste lisible par son libellé.
- Aligné sur le web 0.1.98. Le titre Saisie des écritures est conservé. Rien n’est publié.

### 0.1.92 — 21 déc. 2026
- Paramètres → Bailleurs : créer, modifier et lister les bailleurs lorsque le téléphone est en ligne. DINAC figure parmi les bailleurs. Les fonds propres passent par BAIL-DINAC.
- Paramètres → Projets : rattacher un ou plusieurs bailleurs à un projet. Un projet actif sans bailleur n’est pas opérationnel.
- Saisie des écritures : le choix du projet propose ses bailleurs. S’il n’y en a qu’un, il est prérempli. BAIL-UNESCO n’est plus prérempli pour tous les projets.
- Aligné sur le web 0.1.97. Le filtre des projets affectés et le titre Saisie des écritures sont conservés. CDF et USD restent séparés.

### 0.1.91 — 21 déc. 2026
- Hors ligne, tout rôle sauf l’administrateur ne garde que les projets affectés. Sans affectation, aucun projet ne reste dans le cache local.
- Aligné sur le web 0.1.96. Le titre Saisie des écritures est conservé. CDF et USD restent séparés.

### 0.1.90 — 21 déc. 2026
- Le Lecteur ne garde, hors ligne, que les projets qui lui sont affectés. Sans affectation, aucun projet ne reste dans le cache local.
- Aligné sur le web 0.1.95. CDF et USD restent séparés.

### 0.1.89 — 21 déc. 2026
- Porte Entrée : la liste ne garde que les lignes de ressources du projet. Les lignes de dépenses et QPAD restent hors de cette porte.
- Le menu, le titre, l’aide et les messages affichent **Saisie des écritures**. Les portes restent les mêmes. L’identifiant interne `saisie-assistee` est conservé.
- Aligné sur le web 0.1.94. CDF et USD restent séparés.

### 0.1.88 — 21 déc. 2026
- Saisie assistée : après le choix du projet, la liste propose les lignes actives de ce projet.
- Porte Entrée : si la contrepartie est un compte de fonds ou de subvention, seules les lignes de ressources du projet sont proposées. Les autres portes et les achats à crédit gardent toutes les lignes actives.
- Aligné sur le web 0.1.93. CDF et USD restent séparés.

### 0.1.87 — 21 déc. 2026
- Saisie assistée : **Achats à crédit** est placé à côté des portes. Charge ou immobilisation contre fournisseur, sans trésorerie. Projet et ligne budgétaire obligatoires. CDF et USD restent séparés.
- Aligné sur le web 0.1.92. CDF et USD restent séparés.

### 0.1.86 — 21 déc. 2026
- Auxiliaire : le code d’un nouveau tiers est automatique et progressif, séparé pour chaque type.
- Aligné sur le web 0.1.91. CDF et USD restent séparés.

### 0.1.85 — 21 déc. 2026
- Paiement : la liste montre les fournisseurs enregistrés dans l’auxiliaire tiers. Un nom occasionnel peut figurer sur la pièce sans fiche permanente.
- Saisie assistée : portes Entrée, Sortie, Diverses et Report.
- Aligné sur le web 0.1.90. CDF et USD restent séparés.

### 0.1.84 — 21 déc. 2026
- Saisie assistée : portes Entrée, Sortie, Diverses et Report. La porte filtre les comptes et le parcours.
- Aligné sur le web 0.1.89. CDF et USD restent séparés.

### 0.1.82 — 21 déc. 2026
- Fonds projet : la quote-part 702 ne diminue plus les fonds reçus.
- Aligné sur le web 0.1.87. CDF et USD restent séparés.

### 0.1.81 — 21 déc. 2026
- Fonds projet : les gains de change ne sont plus comptés dans les fonds reçus.
- Aligné sur le web 0.1.86. CDF et USD restent séparés.

### 0.1.80 — 21 déc. 2026
- Saisie : la ligne budgétaire est obligatoire, comme le projet. Le libellé reste manuel. Un dépassement alerte sans bloquer.
- Budget : la liste montre le projet de chaque ligne.

### 0.1.64 — 20 déc. 2026
- Grand livre, balance et états : filtres projet, fonds et bailleur.

### 0.1.17 — 19 déc. 2026 00:47
- Tag source (dépôt windows, code apps) : `android-v0.1.17` → `1f85743`
- Branche : `cursor/dinac-fonds-apps-parity-29fa`
- Garde-fou fonds projet ; Projets (fonds) ; Balance CDF / USD.
- APK local : `dinac-android/release/DINAC-Comptable-0.1.17.apk`. Release GitHub **non publiée**.

### 0.1.16 — 14 déc. 2026
- Tag source : `android-v0.1.16` → `7984ece`
- Release GitHub : `v0.1.16`.

Releases Android déjà publiées : v0.1.0, v0.1.2 … v0.1.8, v0.1.16. Les tags de ce dépôt Releases pointent vers `main` (`8cccabab`).
