# DINAC — Trésorerie : un numéro, deux soldes (CDF + USD)

## Décision Stick (confirmée)

Pour caisse / banque / mobile money (classe 5) :

- **Un numéro de compte** → **deux soldes devises** (CDF et USD).
- **Pas** de sous-comptes ni de numéros séparés par devise.
- **Pas** de contrevaleur affichée sur la balance (pas de conversion forcée CDF↔USD sur le solde).

## Comment ça marche

| Couche | Comportement |
|--------|----------------|
| Plan | Mode « Trésorerie bi-devises » : `devise = NULL`, `autorise_saisie = true`, classe 5. |
| Saisie | La devise de la ligne (`lignes_ecriture.devise`) cible le solde CDF ou USD du **même** compte. |
| Fonds | Contrôle de disponibilité par clé `compteId:CDF` / `compteId:USD`. |
| Balance | Une ligne par numéro, colonnes débit/crédit/solde **CDF** et **USD** côte à côte. |

## Ce que ce n’est pas

- Ce n’est **pas** un parent MULTI + deux feuilles `…01` / `…02`.
- Ce n’est **pas** un compte mono-devise avec conversion à la lecture.

L’API peut encore accepter un mode historique `bi_devise` (parent + sous-comptes) pour compatibilité, mais l’UI Stick ne le propose plus.

## Fichiers clés

- `src/lib/compte-hierarchie.ts` — `isCompteTresoMultiDevise`, `deviseLigneEffective`
- `src/lib/accounting.ts` — résolution saisie / balance par devise de ligne
- `src/lib/fonds-prealables.ts` — soldes par devise
- `src/app/api/comptes/route.ts` — création `treso_multi`
- `src/app/balance/BalanceClient.tsx` — pivot CDF \| USD
- `src/app/plan-comptable/PlanComptableClient.tsx` — création UI
