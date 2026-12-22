# Mapping héritage → plan légal OHADA SYCEBNL

Date : 13 décembre 2026 (Africa/Lubumbashi)  
Référentiel cible : `plan-smt-projet.json` v1.0.0-legal (`statut=legal_applicable`)

## Règle Stick

Toute l’application suit le **plan légal OHADA SYCEBNL** (régime SMT, projet de développement).  
Les comptes hérités / hors plan ne restent **pas** « saisie bloquée » : conversion documentée (fusion, promotion, suppression).

## Tableau de conversion

| Ancien (héritage) | Action | Cible légale | Motif |
|---|---|---|---|
| `401100` Prestataires de services | **Promotion** dans le plan | `401100` Fournisseurs — prestataires de services | Subdivision OHADA 401 ; compte collectif tiers `prestataire` |
| `411000` Clients | **Promotion** dans le plan | `411000` Clients et usagers | Compte collectif OHADA 411 ; tiers `client` |
| `512000` Banque | **Fusion / renumérotation** | `521000` Banque locale | Code trésorerie du plan SMT ; 1 ligne + compte bancaire `BQ01` réaffectés |
| `873295` Smoke local… | **Suppression** | — | Compte test, 0 écriture |
| `885922` Smoke StickHosting… | **Suppression** | — | Compte test, 0 écriture |

## Effets connexes

- `comptes_bancaires.BQ01` : `compte_id` → `521000`
- `lignes_ecriture` sur `512000` → `521000`
- Tiers `P001` (prestataire) reste sur `401100` (désormais légal)
- Tiers `C001` (client) reste sur `411000` (désormais légal)

## Patch

`dinac-comptable/sql/patches/009_convert_legacy_ohada.sql`
