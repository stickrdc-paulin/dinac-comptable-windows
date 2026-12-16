-- Budget prévisionnel pour le tableau d'exécution budgétaire SYCEBNL
-- Isolé : n'impose aucune contrainte sur les écritures / journaux / balance.
CREATE TABLE IF NOT EXISTS budget_lignes (
  id                    UUID PRIMARY KEY DEFAULT dinac_uuid(),
  exercice_id           UUID NOT NULL REFERENCES exercices(id),
  code                  TEXT NOT NULL,
  libelle               TEXT NOT NULL,
  compte_prefixe        TEXT NOT NULL,
  montant_previsionnel  NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_previsionnel >= 0),
  axe_projet_id         UUID REFERENCES axes_analytiques(id),
  actif                 BOOLEAN NOT NULL DEFAULT TRUE,
  cree_le               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exercice_id, code)
);
CREATE INDEX IF NOT EXISTS idx_budget_lignes_exercice ON budget_lignes(exercice_id);
