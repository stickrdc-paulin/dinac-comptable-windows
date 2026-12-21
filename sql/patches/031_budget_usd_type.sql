-- Budget : montant USD natif et type Ressource / Dépense.
-- Les montants CDF déjà saisis restent en CDF. L’USD commence à 0,00.
-- Le type vide reste vide quand le compte ne tranche pas.

ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS montant_previsionnel_usd NUMERIC(18,2) NOT NULL DEFAULT 0;

ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS type_ligne TEXT;

UPDATE budget_lignes
SET type_ligne = 'ressource'
WHERE type_ligne IS NULL
  AND (
    compte_prefixe ~ '^7'
    OR compte_prefixe ~ '^(162|462|165)'
  );

UPDATE budget_lignes
SET type_ligne = 'depense'
WHERE type_ligne IS NULL
  AND compte_prefixe ~ '^[268]';

ALTER TABLE budget_lignes DROP CONSTRAINT IF EXISTS budget_lignes_type_ligne_check;
ALTER TABLE budget_lignes
  ADD CONSTRAINT budget_lignes_type_ligne_check
  CHECK (type_ligne IS NULL OR type_ligne IN ('ressource', 'depense'));
