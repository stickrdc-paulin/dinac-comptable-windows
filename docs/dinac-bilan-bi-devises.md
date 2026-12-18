# DINAC — Bilan bi-devises (soldes natifs)

## Décision Stick

- Trésorerie (caisse / banque / MM) : **un numéro → deux soldes natifs** CDF | USD.
- Bilan : colonnes **CDF | USD** sur les lignes de trésorerie ; **pas** de conversion automatique pour remplir l’autre devise.
- Change uniquement à l’écriture de conversion (taux achat/vente admin) ; après, soldes restent natifs.
- Hors trésorerie bi-devises : une colonne (devise principale / CDF).
- Totaux Actif = Passif en devise principale ; colonne USD seulement pour soldes USD réels (trésorerie).
- **Pas** de modèle sous-comptes 528801 / 528802.

## Implémentation (web 0.1.6)

| Fichier | Rôle |
|---------|------|
| `src/lib/sycebnl-bilan.js` | Agrégation native par devise de ligne + totaux d’équilibre |
| `src/lib/bilan.ts` | Charge `lignes_ecriture.devise` ; `comptes.devise` nullable |
| `src/app/etats/EtatsClient.tsx` | Table bilan CDF \| USD |

## Windows

Miroir `dinac-desktop/electron/sycebnl/bilan.cjs` (et référentiel) **pas encore aligné** dans ce livrable — priorité web live. Suite : PR `dinac-comptable-windows` pour porter le même calcul.
