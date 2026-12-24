-- Clôture des journaux, reports à-nouveaux, exercice suivant.
-- Idempotent. N’écrit aucune pièce et ne clôture aucun exercice.

ALTER TABLE exercices
  ADD COLUMN IF NOT EXISTS journaux_clotures BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE exercices
  ADD COLUMN IF NOT EXISTS journaux_clotures_le TIMESTAMPTZ;
ALTER TABLE exercices
  ADD COLUMN IF NOT EXISTS journaux_clotures_par UUID REFERENCES utilisateurs(id);
ALTER TABLE exercices
  ADD COLUMN IF NOT EXISTS reports_exercice_suivant_id UUID REFERENCES exercices(id);

INSERT INTO journaux (code, libelle, type_journal)
SELECT 'AN', 'Reports à-nouveaux', 'OD'
WHERE NOT EXISTS (SELECT 1 FROM journaux WHERE code = 'AN');
UPDATE journaux SET libelle = 'Reports à-nouveaux' WHERE code = 'AN';
