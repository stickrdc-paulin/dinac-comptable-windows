-- Extension Dinac Comptable existant → modèle SYCEBNL MVP (profil, plan, axes, PJ)
-- Pas de nouveau produit : patch sur schéma MVP déjà en place.
-- Idempotent : safe sur bases déjà créées (ADD COLUMN IF NOT EXISTS).

CREATE OR REPLACE FUNCTION dinac_uuid() RETURNS uuid
LANGUAGE sql
AS $$
  SELECT (
    lpad(to_hex((random() * 4294967295)::bigint), 8, '0') ||
    lpad(to_hex((random() * 65535)::bigint), 4, '0') ||
    '4' ||
    lpad(to_hex((random() * 4095)::bigint), 3, '0') ||
    substr('89ab', 1 + (floor(random() * 4))::int, 1) ||
    lpad(to_hex((random() * 4095)::bigint), 3, '0') ||
    lpad(to_hex((random() * 281474976710655)::bigint), 12, '0')
  )::uuid;
$$;

CREATE TABLE IF NOT EXISTS organisation_profil (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  referentiel     TEXT NOT NULL DEFAULT 'SYCEBNL',
  type_entite     TEXT NOT NULL CHECK (type_entite IN ('association', 'projet_developpement')),
  regime          TEXT NOT NULL CHECK (regime IN ('normal', 'smt')),
  libelle         TEXT NOT NULL,
  code_projet     TEXT,
  bailleur_defaut TEXT,
  devise          TEXT NOT NULL DEFAULT 'CDF',
  notes           TEXT,
  modifie_le      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS referentiel TEXT NOT NULL DEFAULT 'SYCEBNL';
ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS autorise_saisie BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS compte_systeme BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS axes_analytiques (
  id         UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code       TEXT NOT NULL UNIQUE,
  libelle    TEXT NOT NULL,
  type_axe   TEXT NOT NULL CHECK (type_axe IN ('projet', 'fonds', 'bailleur')),
  actif      BOOLEAN NOT NULL DEFAULT TRUE,
  cree_le    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS axe_projet_id UUID REFERENCES axes_analytiques(id);
ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS axe_fonds_id UUID REFERENCES axes_analytiques(id);
ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS axe_bailleur_id UUID REFERENCES axes_analytiques(id);

ALTER TABLE ecritures
  ADD COLUMN IF NOT EXISTS piece_justifiee_absence BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ecritures
  ADD COLUMN IF NOT EXISTS motif_absence_piece TEXT;
ALTER TABLE ecritures
  ADD COLUMN IF NOT EXISTS piece_jointe_nom TEXT;
ALTER TABLE ecritures
  ADD COLUMN IF NOT EXISTS piece_jointe_chemin TEXT;

INSERT INTO journaux (code, libelle, type_journal)
SELECT 'MM', 'Mobile Money', 'MOBILE_MONEY'
WHERE NOT EXISTS (SELECT 1 FROM journaux WHERE code = 'MM');
UPDATE journaux
SET libelle = 'Mobile Money', type_journal = 'MOBILE_MONEY'
WHERE code = 'MM';
