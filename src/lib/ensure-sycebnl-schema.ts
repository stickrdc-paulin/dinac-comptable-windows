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

CREATE TABLE IF NOT EXISTS rh_bareme (
  id                 UUID PRIMARY KEY DEFAULT dinac_uuid(),
  classification     TEXT NOT NULL,
  echelon            TEXT NOT NULL,
  libelle            TEXT,
  salaire_base_jour  NUMERIC(18,2),
  salaire_base_mois  NUMERIC(18,2),
  actif              BOOLEAN NOT NULL DEFAULT TRUE,
  cree_le            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (classification, echelon)
);
ALTER TABLE rh_bareme
  ADD COLUMN IF NOT EXISTS coeff_smig NUMERIC(12,4);
ALTER TABLE rh_agents
  ADD COLUMN IF NOT EXISTS bareme_id UUID REFERENCES rh_bareme(id);
-- Seed historique en montants absolus (migration → coeff dès SMIG défini).
INSERT INTO rh_bareme (classification, echelon, libelle, salaire_base_jour, salaire_base_mois)
VALUES
  ('A', '1', 'Cadre A1', 45000, 1170000),
  ('A', '2', 'Cadre A2', 52000, 1352000),
  ('B', '1', 'Agent B1', 28000, 728000),
  ('B', '2', 'Agent B2', 32000, 832000),
  ('C', '1', 'Support C1', 18000, 468000)
ON CONFLICT (classification, echelon) DO NOTHING;

ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS devise TEXT NOT NULL DEFAULT 'CDF';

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
  RETURN ABS(v_debit - v_credit) < 0.005 AND v_debit > 0;
END;
$$;

-- Achat / vente USD : tous deux en FC pour 1 USD (défauts Stick 2300 / 2280).
INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info)
VALUES
  (CURRENT_DATE, 'USD', 'CDF', 2300, 'seed|achat'),
  (CURRENT_DATE, 'CDF', 'USD', 2280, 'seed|vente')
ON CONFLICT (date_taux, devise_source, devise_cible) DO NOTHING;

-- Migrer un ancien taux inverse CDF→USD (< 1) vers FC pour 1 USD.
UPDATE taux_change
SET taux = ROUND((1::numeric / NULLIF(taux, 0)), 6),
    source_info = COALESCE(source_info, '') || '|migre-fc-par-usd'
WHERE devise_source = 'CDF' AND devise_cible = 'USD'
  AND taux > 0 AND taux < 1
  AND (source_info IS NULL OR source_info NOT LIKE '%migre-fc-par-usd%');

CREATE TABLE IF NOT EXISTS rh_parametres (
  cle          TEXT PRIMARY KEY,
  libelle      TEXT NOT NULL,
  valeur_num   NUMERIC(18,2),
  devise       TEXT NOT NULL DEFAULT 'CDF',
  notes        TEXT,
  modifie_le   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE rh_parametres
  ADD COLUMN IF NOT EXISTS valeur_texte TEXT;
INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes)
VALUES
  (
    'smig_mois',
    'SMIG mensuel',
    NULL,
    'CDF',
    'Salaire minimum interprofessionnel garanti (mensuel). Éditable — référence barème / contrôle fiches. Plancher = SMIG × 1.'
  ),
  (
    'smig_jour',
    'SMIG journalier',
    NULL,
    'CDF',
    'SMIG par jour ouvrable (optionnel). Si vide, dérivé du mensuel ÷ 26.'
  ),
  (
    'smig_heure',
    'SMIG horaire',
    NULL,
    'CDF',
    'SMIG par heure (optionnel). Si vide, dérivé du journalier ÷ 8 heures ouvrables.'
  )
ON CONFLICT (cle) DO NOTHING;
INSERT INTO rh_parametres (cle, libelle, valeur_num, valeur_texte, devise, notes)
VALUES
  (
    'compte_tresorerie_salaires',
    'Compte trésorerie salaires',
    NULL,
    NULL,
    'CDF',
    'Compte de trésorerie (classe 5) destinée au paiement des salaires. Contrôle des fonds avant ordre masse.'
  ),
  (
    'compte_charge_salaires',
    'Compte de charge salaires',
    NULL,
    NULL,
    'CDF',
    'Compte de charge (ex. 641) proposé par défaut à la comptabilisation.'
  ),
  (
    'compte_salaires_a_payer',
    'Compte salaires à payer',
    NULL,
    NULL,
    'CDF',
    'Compte de règlement / salaires à payer (ex. 421) proposé par défaut à la comptabilisation.'
  )
ON CONFLICT (cle) DO NOTHING;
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
