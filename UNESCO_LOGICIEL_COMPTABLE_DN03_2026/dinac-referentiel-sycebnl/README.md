# Référentiel SYCEBNL (données + règles)

**Pas une application.** Module de données/règles consommé par les apps **Dinac Comptable v0.1.8** déjà existantes :

- `../dinac-desktop/` (Windows Electron)
- `../dinac-android/` (Capacitor)
- `../dinac-comptable/` (API / seed)

| Fichier | Rôle |
| --- | --- |
| `profil.defaults.json` | Projet de développement · régime SMT · sigle SYCEBNL |
| `plan-smt-projet.json` | Comptes pilote (provisoire expert) |
| `journaux.json` | OD, AC, BQ, CA, **MM** |
| `axes.defaults.json` | Projet / fonds / bailleur |
| `rules.cjs` / `rules.js` | Équilibre, comptes autorisés, PJ trésorerie/dépense |

**Pas de Release** tant que Stick n’a pas validé le plan MVP.
