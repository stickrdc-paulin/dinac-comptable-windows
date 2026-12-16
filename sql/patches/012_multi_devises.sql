-- Multi-devises USD / CDF : comptes, taux du jour, lignes (contrevaleur CDF pour équilibre).

ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS devise TEXT NOT NULL DEFAULT 'CDF';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'comptes_devise_check'
  ) THEN
    ALTER TABLE comptes
      ADD CONSTRAINT comptes_devise_check CHECK (devise IN ('CDF', 'USD'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS taux_change (
  id             UUID PRIMARY KEY DEFAULT dinac_uuid(),
  date_taux      DATE NOT NULL,
  devise_source  TEXT NOT NULL CHECK (devise_source IN ('CDF', 'USD')),
  devise_cible   TEXT NOT NULL CHECK (devise_cible IN ('CDF', 'USD')),
  taux           NUMERIC(18,6) NOT NULL CHECK (taux > 0),
  source_info    TEXT,
  cree_le        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (date_taux, devise_source, devise_cible)
);

CREATE INDEX IF NOT EXISTS idx_taux_change_date ON taux_change(date_taux DESC);

ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS devise TEXT NOT NULL DEFAULT 'CDF';
ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS taux_cdf NUMERIC(18,6) NOT NULL DEFAULT 1;
ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS montant_saisi NUMERIC(18,2);
ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS devise_saisie TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'lignes_ecriture_devise_check'
  ) THEN
    ALTER TABLE lignes_ecriture
      ADD CONSTRAINT lignes_ecriture_devise_check CHECK (devise IN ('CDF', 'USD'));
  END IF;
END $$;

-- Équilibre en contrevaleur CDF (même devise ⇒ taux 1 ; mixte ⇒ taux du jour).
CREATE OR REPLACE FUNCTION verifier_equilibre_ecriture(p_ecriture_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_debit NUMERIC(18,2);
  v_credit NUMERIC(18,2);
BEGIN
  SELECT
    COALESCE(SUM(ROUND(debit * COALESCE(NULLIF(taux_cdf, 0), 1), 2)), 0),
    COALESCE(SUM(ROUND(credit * COALESCE(NULLIF(taux_cdf, 0), 1), 2)), 0)
    INTO v_debit, v_credit
  FROM lignes_ecriture
  WHERE ecriture_id = p_ecriture_id;
  RETURN ABS(v_debit - v_credit) < 0.02 AND v_debit > 0;
END;
$$;

-- Achat / vente USD : tous deux en FC pour 1 USD (défauts Stick 2300 / 2280).
INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info)
VALUES
  (CURRENT_DATE, 'USD', 'CDF', 2300, 'seed|achat'),
  (CURRENT_DATE, 'CDF', 'USD', 2280, 'seed|vente')
ON CONFLICT (date_taux, devise_source, devise_cible) DO NOTHING;
