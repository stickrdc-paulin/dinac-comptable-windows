-- Comptes parent (sans devise) + sous-comptes CDF / USD (PCU / SYCEBNL).
-- Un solde = une devise = un compte feuille. Pas de solde multi-devises sur un seul compte.

ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES comptes(id);

CREATE INDEX IF NOT EXISTS idx_comptes_parent ON comptes(parent_id);

-- Devise nullable pour les parents (regroupement sans saisie).
ALTER TABLE comptes ALTER COLUMN devise DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'comptes_devise_check'
  ) THEN
    ALTER TABLE comptes DROP CONSTRAINT comptes_devise_check;
  END IF;
  ALTER TABLE comptes
    ADD CONSTRAINT comptes_devise_check
    CHECK (devise IS NULL OR devise IN ('CDF', 'USD'));
END $$;

COMMENT ON COLUMN comptes.parent_id IS
  'Sous-compte : pointe vers le compte parent sans devise (bi-devises CDF/USD).';
COMMENT ON COLUMN comptes.devise IS
  'NULL = compte parent (regroupement, pas de saisie) ; CDF ou USD = compte feuille.';
