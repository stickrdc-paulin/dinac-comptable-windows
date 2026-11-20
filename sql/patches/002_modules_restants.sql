-- Patch modules restants (auxiliaire, banque, lettrage, pointage)
-- Idempotent — safe sur prod déjà migrée

ALTER TABLE tiers ADD COLUMN IF NOT EXISTS compte_id UUID REFERENCES comptes(id);
ALTER TABLE tiers ADD COLUMN IF NOT EXISTS telephone TEXT;
ALTER TABLE tiers ADD COLUMN IF NOT EXISTS email TEXT;

ALTER TABLE lignes_ecriture ADD COLUMN IF NOT EXISTS tiers_id UUID REFERENCES tiers(id);
ALTER TABLE lignes_ecriture ADD COLUMN IF NOT EXISTS lettrage TEXT;
ALTER TABLE lignes_ecriture ADD COLUMN IF NOT EXISTS pointe BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_lignes_tiers ON lignes_ecriture(tiers_id);
CREATE INDEX IF NOT EXISTS idx_lignes_lettrage ON lignes_ecriture(lettrage);

CREATE TABLE IF NOT EXISTS releves_bancaires (
  id                 UUID PRIMARY KEY DEFAULT dinac_uuid(),
  compte_bancaire_id UUID NOT NULL REFERENCES comptes_bancaires(id) ON DELETE CASCADE,
  date_operation     DATE NOT NULL,
  libelle            TEXT NOT NULL,
  montant            NUMERIC(18,2) NOT NULL,
  pointe             BOOLEAN NOT NULL DEFAULT FALSE,
  ligne_ecriture_id  UUID REFERENCES lignes_ecriture(id),
  cree_le            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_releves_compte ON releves_bancaires(compte_bancaire_id);
