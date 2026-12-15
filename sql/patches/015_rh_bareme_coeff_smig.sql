-- Patch 015 — barème en coefficients du SMIG
ALTER TABLE rh_bareme
  ADD COLUMN IF NOT EXISTS coeff_smig NUMERIC(12,4);

COMMENT ON COLUMN rh_bareme.coeff_smig IS
  'Coefficient × SMIG. salaire_base_* = coeff × SMIG (jour/mois). Migration auto à l’enregistrement SMIG.';
