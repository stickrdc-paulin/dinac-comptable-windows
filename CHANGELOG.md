# Journal des versions — DINAC Comptable

Les numéros **web**, **Windows** et **Android** évoluent séparément.
Les tags GitHub `v0.1.x` de `dinac-comptable-windows` restent les **Releases installateur Windows**. Ils pointent vers `main` (`d61b700`, README seul). Les sources versionnées utilisent les préfixes `web-v*`, `windows-v*`, `android-v*`.

Dépôt unique des sources : https://github.com/stickrdc-paulin/dinac-comptable-windows  
APK : https://github.com/stickrdc-paulin/dinac-comptable-android  
Live web : https://dinac.stickrdc.cd

Aucune fusion vers `main` sans accord.

---

## Web (https://dinac.stickrdc.cd)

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

Installateurs : `dinac-desktop/release/`. Dernière Release GitHub : **v0.1.26**.

### 0.1.26 — 19 déc. 2026 00:47 (Release GitHub 19 déc. 09:30 Africa/Lubumbashi)
- Tag source : `windows-v0.1.26` → `1f85743`
- Tag Release installateur : `v0.1.26` (comme les Releases précédentes, tagué sur `main` README)
- Branche : `cursor/dinac-fonds-apps-parity-29fa`
- Garde-fou fonds projet hors ligne ; écran Projets (fonds) ; Balance CDF / USD.
- Release : https://github.com/stickrdc-paulin/dinac-comptable-windows/releases/tag/v0.1.26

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
- Release GitHub `v0.1.16` (installeur), taguée sur `main` README.

Versions Windows 0.1.3 à 0.1.16 : Releases GitHub `v0.1.3` … `v0.1.16`, toutes taguées sur `main` (`d61b700`).  
Les installateurs 0.1.17 à 0.1.25 existent en local ; leurs sources sont taguées `windows-v0.1.17` … `windows-v0.1.25`. Releases installateur non republiées (saut 0.1.16 → 0.1.26).

---

## Android

Dépôt Releases : `stickrdc-paulin/dinac-comptable-android`. Dernière Release publique : **v0.1.17**.

### 0.1.17 — 19 déc. 2026 00:47 (Release GitHub 19 déc. 09:29 Africa/Lubumbashi)
- Tag source (dépôt windows, code apps) : `android-v0.1.17` → `1f85743`
- Tag Release APK : `v0.1.17`
- Branche : `cursor/dinac-fonds-apps-parity-29fa`
- Garde-fou fonds projet ; Projets (fonds) ; Balance CDF / USD.
- Release : https://github.com/stickrdc-paulin/dinac-comptable-android/releases/tag/v0.1.17

### 0.1.16 — 14 déc. 2026
- Tag source : `android-v0.1.16` → `7984ece`
- Release GitHub : `v0.1.16`.

Releases Android déjà publiées : v0.1.0, v0.1.2 … v0.1.8, v0.1.16, v0.1.17. Les tags de ce dépôt Releases pointent vers `main` (`8cccabab`).
