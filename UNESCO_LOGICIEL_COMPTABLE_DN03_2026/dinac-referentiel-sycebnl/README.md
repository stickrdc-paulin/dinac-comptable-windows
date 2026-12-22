# Référentiel SYCEBNL (données + règles)

**Pas une application.** Module de données/règles consommé par les apps **Dinac Comptable v0.1.8** déjà existantes :

- `../dinac-desktop/` (Windows Electron)
- `../dinac-android/` (Capacitor)
- `../dinac-comptable/` (API / seed)

| Fichier | Rôle |
| --- | --- |
| `profil.defaults.json` | Projet de développement · régime SMT · sigle SYCEBNL |
| `plan-smt-projet.json` | **Plan légal** OHADA SYCEBNL SMT (`statut=legal_applicable`) |
| `MAPPING_HERITAGE_OHADA.md` | Conversion comptes hérités → codes légaux |
| `journaux.json` | OD, AC, BQ, CA, **MM** |
| `axes.defaults.json` | Projet / fonds / bailleur |
| `rules.cjs` / `rules.js` | Équilibre, comptes autorisés, PJ trésorerie/dépense |

Plan opérationnel Stick 13 déc 2026 : v1.0.0-legal.
