import { query } from "./db";

/**
 * Garantit le schéma SYCEBNL sur une base déjà créée (idempotent).
 * Corrige le crash sync : column "referentiel" does not exist.
 */
let ensured = false;
let ensuring: Promise<void> | null = null;

const ENSURE_SQL = `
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
VALUES ('MM', 'Mobile Money', 'MOBILE_MONEY')
ON CONFLICT (code) DO UPDATE SET
  libelle = EXCLUDED.libelle,
  type_journal = EXCLUDED.type_journal;

INSERT INTO axes_analytiques (code, libelle, type_axe)
VALUES
  ('PRJ-DN03', 'Projet logiciel comptable DINAC', 'projet'),
  ('FDS-UNESCO', 'Fonds UNESCO DN03', 'fonds'),
  ('BAIL-UNESCO', 'UNESCO', 'bailleur')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS fonction TEXT;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS departement TEXT;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS salaire_base_jour NUMERIC(18,2);
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS salaire_base_mois NUMERIC(18,2);
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS indemnite_logement NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS indemnite_transport NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS jours_ouvrables_defaut SMALLINT NOT NULL DEFAULT 26;
ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS jours_pointes NUMERIC(8,2);
ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS salaire_base_applique NUMERIC(18,2);
ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS brut NUMERIC(18,2);
ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS cotisations NUMERIC(18,2);
ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS ipr NUMERIC(18,2);
ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS net_a_payer NUMERIC(18,2);
`;

export async function ensureSycebnlSchema(): Promise<void> {
  if (ensured) return;
  if (ensuring) {
    await ensuring;
    return;
  }
  ensuring = (async () => {
    await query(ENSURE_SQL);
    ensured = true;
  })();
  try {
    await ensuring;
  } finally {
    ensuring = null;
  }
}
