-- Dates de projet, prorogation, phase de préparation, clôture de projet.
-- N’écrit aucune pièce. N’invente aucune date ni aucun montant.
-- Les projets déjà en base restent sans dates tant qu’elles ne sont pas saisies.

ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_ouverture DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_debut_preparation DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_debut_execution DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_fin DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS clos BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_cloture DATE;

ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS phase_projet TEXT;

ALTER TABLE budget_lignes DROP CONSTRAINT IF EXISTS budget_lignes_phase_projet_check;
ALTER TABLE budget_lignes
  ADD CONSTRAINT budget_lignes_phase_projet_check
  CHECK (
    phase_projet IS NULL
    OR phase_projet IN ('preparation', 'execution')
  );

-- Les dépenses déjà en base étaient des dépenses d’exécution.
-- Aucun montant n’est modifié. Les ressources restent sans phase.
UPDATE budget_lignes
SET phase_projet = 'execution'
WHERE type_ligne = 'depense'
  AND phase_projet IS NULL;

CREATE TABLE IF NOT EXISTS projet_prorogations (
  id                  UUID PRIMARY KEY DEFAULT dinac_uuid(),
  axe_projet_id       UUID NOT NULL REFERENCES axes_analytiques(id),
  ancienne_date_fin   DATE NOT NULL,
  nouvelle_date_fin   DATE NOT NULL,
  motif               TEXT NOT NULL,
  utilisateur_id      UUID REFERENCES utilisateurs(id),
  cree_le             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projet_prorogations_projet
  ON projet_prorogations(axe_projet_id, cree_le);

CREATE TABLE IF NOT EXISTS projet_clotures (
  id                  UUID PRIMARY KEY DEFAULT dinac_uuid(),
  axe_projet_id       UUID NOT NULL REFERENCES axes_analytiques(id),
  date_cloture        DATE NOT NULL,
  utilisateur_id      UUID REFERENCES utilisateurs(id),
  motif               TEXT,
  pieces              JSONB NOT NULL DEFAULT '[]'::jsonb,
  cree_le             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projet_clotures_projet
  ON projet_clotures(axe_projet_id, cree_le);
