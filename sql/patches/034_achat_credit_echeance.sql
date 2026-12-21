-- Achats à crédit : date d’échéance pour le suivi des paiements.
-- Les montants déjà saisis ne changent pas. Aucune date n’est inventée.

ALTER TABLE brouillard_ecritures
  ADD COLUMN IF NOT EXISTS date_echeance DATE;

ALTER TABLE echeances
  ADD COLUMN IF NOT EXISTS ecriture_id UUID REFERENCES ecritures(id);
ALTER TABLE echeances
  ADD COLUMN IF NOT EXISTS brouillard_id UUID REFERENCES brouillard_ecritures(id);
ALTER TABLE echeances
  ADD COLUMN IF NOT EXISTS origine TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_echeances_ecriture
  ON echeances(ecriture_id)
  WHERE ecriture_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_echeances_brouillard
  ON echeances(brouillard_id)
  WHERE brouillard_id IS NOT NULL;
