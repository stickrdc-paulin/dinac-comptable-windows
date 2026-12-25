-- Engagement budgétaire lisible en USD et en CDF. Pas de compte inventé.
ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS montant_engagement_usd NUMERIC(18,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN budget_lignes.montant_engagement_usd IS
  'App. 22 (d) Engagement complémentaire en USD, distinct du CDF, sans conversion.';
