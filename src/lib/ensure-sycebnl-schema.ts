import { query } from "./db";
import { runWithLivreBypass } from "./livres-contexte";
import { LIVRES_REEL_VIERGE_SQL, LIVRES_SCHEMA_SQL } from "./livres-schema";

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

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'comptes'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%classe%'
  LOOP
    EXECUTE format('ALTER TABLE comptes DROP CONSTRAINT %I', r.conname);
  END LOOP;
  ALTER TABLE comptes
    ADD CONSTRAINT comptes_classe_check CHECK (classe BETWEEN 1 AND 9);
EXCEPTION
  WHEN duplicate_object THEN
    NULL;
END $$;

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

INSERT INTO axes_analytiques (code, libelle, type_axe)
SELECT v.code, v.libelle, v.type_axe
FROM (VALUES
  ('PRJ-DN03', 'Projet logiciel comptable DINAC', 'projet'),
  ('FDS-UNESCO', 'Fonds UNESCO DN03', 'fonds'),
  ('BAIL-UNESCO', 'UNESCO', 'bailleur'),
  ('BAIL-DINAC', 'DINAC', 'bailleur')
) AS v(code, libelle, type_axe)
WHERE NOT EXISTS (
  SELECT 1 FROM axes_analytiques a WHERE a.code = v.code
);

ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS fonction TEXT;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS departement TEXT;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS salaire_base_jour NUMERIC(18,2);
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS salaire_base_mois NUMERIC(18,2);
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS indemnite_logement NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS indemnite_transport NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS jours_ouvrables_defaut SMALLINT NOT NULL DEFAULT 26;
ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS axe_projet_id UUID REFERENCES axes_analytiques(id);
ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS axe_projet_id UUID REFERENCES axes_analytiques(id);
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
-- Uniquement le livre d’exercice : le livre réel reste sans barème prérempli.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_bareme' AND column_name = 'livre'
  ) THEN
    INSERT INTO rh_bareme (classification, echelon, libelle, salaire_base_jour, salaire_base_mois, livre)
    SELECT v.classification, v.echelon, v.libelle, v.jour, v.mois, 'exercice'
    FROM (VALUES
      ('A', '1', 'Cadre A1', 45000::numeric, 1170000::numeric),
      ('A', '2', 'Cadre A2', 52000::numeric, 1352000::numeric),
      ('B', '1', 'Agent B1', 28000::numeric, 728000::numeric),
      ('B', '2', 'Agent B2', 32000::numeric, 832000::numeric),
      ('C', '1', 'Support C1', 18000::numeric, 468000::numeric)
    ) AS v(classification, echelon, libelle, jour, mois)
    WHERE NOT EXISTS (
      SELECT 1 FROM rh_bareme b
      WHERE b.classification = v.classification AND b.echelon = v.echelon AND b.livre = 'exercice'
    );
  ELSE
    INSERT INTO rh_bareme (classification, echelon, libelle, salaire_base_jour, salaire_base_mois)
    VALUES
      ('A', '1', 'Cadre A1', 45000, 1170000),
      ('A', '2', 'Cadre A2', 52000, 1352000),
      ('B', '1', 'Agent B1', 28000, 728000),
      ('B', '2', 'Agent B2', 32000, 832000),
      ('C', '1', 'Support C1', 18000, 468000)
    ON CONFLICT (classification, echelon) DO NOTHING;
  END IF;
END $$;

ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS devise TEXT DEFAULT 'CDF';
ALTER TABLE comptes
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES comptes(id);
-- Parents bi-devises : devise NULL (pas de solde multi-devises sur un seul compte).
DO $$
BEGIN
  BEGIN
    ALTER TABLE comptes ALTER COLUMN devise DROP NOT NULL;
  EXCEPTION WHEN others THEN NULL;
  END;
  BEGIN
    ALTER TABLE comptes ALTER COLUMN devise SET DEFAULT 'CDF';
  EXCEPTION WHEN others THEN NULL;
  END;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'comptes_devise_check') THEN
    ALTER TABLE comptes DROP CONSTRAINT comptes_devise_check;
  END IF;
  BEGIN
    ALTER TABLE comptes
      ADD CONSTRAINT comptes_devise_check
      CHECK (devise IS NULL OR devise IN ('CDF', 'USD'));
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
CREATE INDEX IF NOT EXISTS idx_comptes_parent ON comptes(parent_id);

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

ALTER TABLE ecritures
  ADD COLUMN IF NOT EXISTS ecriture_change BOOLEAN NOT NULL DEFAULT FALSE;

-- Équilibre en unité monétaire légale. Hors change et reports, chaque devise
-- native présente doit aussi équilibrer. La pièce de change officielle et les
-- reports qui suivent une conversion s’équilibrent en contrevaleur CDF.
CREATE OR REPLACE FUNCTION verifier_equilibre_ecriture(p_ecriture_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_debit NUMERIC(18,2);
  v_credit NUMERIC(18,2);
  v_d_cdf NUMERIC(18,2);
  v_c_cdf NUMERIC(18,2);
  v_d_usd NUMERIC(18,2);
  v_c_usd NUMERIC(18,2);
  v_legal_seulement BOOLEAN;
BEGIN
  SELECT
    COALESCE(SUM(ROUND(debit * COALESCE(NULLIF(taux_cdf, 0), 1), 2)), 0),
    COALESCE(SUM(ROUND(credit * COALESCE(NULLIF(taux_cdf, 0), 1), 2)), 0)
    INTO v_debit, v_credit
  FROM lignes_ecriture
  WHERE ecriture_id = p_ecriture_id;

  IF NOT (ABS(v_debit - v_credit) < 0.005 AND v_debit > 0) THEN
    RETURN FALSE;
  END IF;

  SELECT COALESCE(e.ecriture_change, FALSE) OR COALESCE(e.piece, '') LIKE 'AN-%'
    INTO v_legal_seulement
  FROM ecritures e
  WHERE e.id = p_ecriture_id;

  IF COALESCE(v_legal_seulement, FALSE) THEN
    RETURN TRUE;
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(devise, ''), 'CDF')) <> 'USD' THEN debit ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(devise, ''), 'CDF')) <> 'USD' THEN credit ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(devise, ''), 'CDF')) = 'USD' THEN debit ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN UPPER(COALESCE(NULLIF(devise, ''), 'CDF')) = 'USD' THEN credit ELSE 0 END), 0)
    INTO v_d_cdf, v_c_cdf, v_d_usd, v_c_usd
  FROM lignes_ecriture
  WHERE ecriture_id = p_ecriture_id;

  IF (v_d_cdf > 0 OR v_c_cdf > 0) AND (ABS(v_d_cdf - v_c_cdf) >= 0.005 OR v_d_cdf <= 0) THEN
    RETURN FALSE;
  END IF;
  IF (v_d_usd > 0 OR v_c_usd > 0) AND (ABS(v_d_usd - v_c_usd) >= 0.005 OR v_d_usd <= 0) THEN
    RETURN FALSE;
  END IF;
  RETURN TRUE;
END;
$$;

-- Comptes officiels de change et de clôture. 478100 et 478200 ne sont pas ouverts.
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '676000', 'Pertes de change financières', 6, 'charge', 'debiteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '676000');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '776000', 'Gains de change financiers', 7, 'produit', 'crediteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '776000');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '478110', 'Écart de conversion – actif, diminution des créances d’exploitation', 4, 'actif', 'debiteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '478110');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '478210', 'Écart de conversion – actif, diminution des créances financières', 4, 'actif', 'debiteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '478210');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '478310', 'Écart de conversion – actif, augmentation des dettes d’exploitation', 4, 'actif', 'debiteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '478310');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '478410', 'Écart de conversion – actif, augmentation des dettes financières', 4, 'actif', 'debiteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '478410');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '479110', 'Écart de conversion – passif, augmentation des créances d’exploitation', 4, 'passif', 'crediteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '479110');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '479210', 'Écart de conversion – passif, augmentation des créances financières', 4, 'passif', 'crediteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '479210');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '479310', 'Écart de conversion – passif, diminution des dettes d’exploitation', 4, 'passif', 'crediteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '479310');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '479410', 'Écart de conversion – passif, diminution des dettes financières', 4, 'passif', 'crediteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '479410');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '194000', 'Provisions pour pertes de change', 1, 'passif', 'crediteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '194000');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '697100', 'Dotations aux provisions pour risques et charges', 6, 'charge', 'debiteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '697100');
INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, devise, autorise_saisie, actif, compte_systeme)
SELECT '797100', 'Reprises de provisions pour risques et charges', 7, 'produit', 'crediteur', NULL, TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '797100');

-- Achat / vente USD : tous deux en FC pour 1 USD (défauts Stick 2300 / 2280).
-- Seed du livre d’exercice seulement. Le livre réel ne reprend pas ces taux.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'taux_change' AND column_name = 'livre'
  ) THEN
    INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info, livre)
    SELECT CURRENT_DATE, v.src, v.dst, v.taux, v.info, 'exercice'
    FROM (VALUES
      ('USD', 'CDF', 2300::numeric, 'seed|achat'),
      ('CDF', 'USD', 2280::numeric, 'seed|vente')
    ) AS v(src, dst, taux, info)
    WHERE NOT EXISTS (
      SELECT 1 FROM taux_change t
      WHERE t.date_taux = CURRENT_DATE
        AND t.devise_source = v.src
        AND t.devise_cible = v.dst
        AND t.livre = 'exercice'
    );
  ELSE
    INSERT INTO taux_change (date_taux, devise_source, devise_cible, taux, source_info)
    VALUES
      (CURRENT_DATE, 'USD', 'CDF', 2300, 'seed|achat'),
      (CURRENT_DATE, 'CDF', 'USD', 2280, 'seed|vente')
    ON CONFLICT (date_taux, devise_source, devise_cible) DO NOTHING;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS taux_direction (
  date_taux    DATE PRIMARY KEY,
  taux         NUMERIC(18,6) NOT NULL CHECK (taux > 0),
  source_info  TEXT,
  cree_le      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'taux_direction' AND column_name = 'livre'
  ) THEN
    INSERT INTO taux_direction (date_taux, taux, source_info, livre)
    SELECT CURRENT_DATE, 2300, 'seed|direction', 'exercice'
    WHERE NOT EXISTS (
      SELECT 1 FROM taux_direction t
      WHERE t.date_taux = CURRENT_DATE AND t.livre = 'exercice'
    );
  ELSE
    INSERT INTO taux_direction (date_taux, taux, source_info)
    VALUES (CURRENT_DATE, 2300, 'seed|direction')
    ON CONFLICT (date_taux) DO NOTHING;
  END IF;
END $$;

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
  valeur_num   NUMERIC(18,6),
  devise       TEXT NOT NULL DEFAULT 'CDF',
  notes        TEXT,
  modifie_le   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_parametres' AND column_name = 'livre'
  ) THEN
    INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes, livre)
    SELECT v.cle, v.libelle, NULL, 'CDF', v.notes, 'exercice'
    FROM (VALUES
      ('smig_mois', 'SMIG mensuel', 'Salaire minimum interprofessionnel garanti (mensuel). Éditable — référence barème / contrôle fiches.'),
      ('smig_jour', 'SMIG journalier', 'SMIG par jour ouvrable (optionnel). Si vide, dérivé du mensuel ÷ 26.')
    ) AS v(cle, libelle, notes)
    WHERE NOT EXISTS (
      SELECT 1 FROM rh_parametres p WHERE p.cle = v.cle AND p.livre = 'exercice'
    );
  ELSE
    INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes)
    VALUES
      (
        'smig_mois',
        'SMIG mensuel',
        NULL,
        'CDF',
        'Salaire minimum interprofessionnel garanti (mensuel). Éditable — référence barème / contrôle fiches.'
      ),
      (
        'smig_jour',
        'SMIG journalier',
        NULL,
        'CDF',
        'SMIG par jour ouvrable (optionnel). Si vide, dérivé du mensuel ÷ 26.'
      )
    ON CONFLICT (cle) DO NOTHING;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS budget_lignes (
  id                    UUID PRIMARY KEY DEFAULT dinac_uuid(),
  exercice_id           UUID NOT NULL REFERENCES exercices(id),
  code                  TEXT NOT NULL,
  libelle               TEXT NOT NULL,
  compte_prefixe        TEXT NOT NULL,
  montant_previsionnel  NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_previsionnel >= 0),
  axe_projet_id         UUID REFERENCES axes_analytiques(id),
  actif                 BOOLEAN NOT NULL DEFAULT TRUE,
  cree_le               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_budget_lignes_exercice ON budget_lignes(exercice_id);

ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS axe_fonds_id UUID REFERENCES axes_analytiques(id);
ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS axe_bailleur_id UUID REFERENCES axes_analytiques(id);
ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS montant_engagement NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS montant_engagement_usd NUMERIC(18,2) NOT NULL DEFAULT 0;

-- Seed budget sans axe : rattacher au projet DINAC (PRJ-DN03) si présent.
UPDATE budget_lignes bl
SET axe_projet_id = a.id, modifie_le = NOW()
FROM axes_analytiques a
WHERE a.code = 'PRJ-DN03' AND a.type_axe = 'projet'
  AND bl.axe_projet_id IS NULL
  AND bl.axe_fonds_id IS NULL
  AND bl.axe_bailleur_id IS NULL;

-- Chaque projet peut avoir le même code de ligne ; l’unicité suit le rattachement.
ALTER TABLE budget_lignes DROP CONSTRAINT IF EXISTS budget_lignes_exercice_id_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_budget_lignes_exercice_code_axe
  ON budget_lignes (
    exercice_id,
    code,
    COALESCE(axe_projet_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(axe_fonds_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(axe_bailleur_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS budget_ligne_id UUID REFERENCES budget_lignes(id);

CREATE TABLE IF NOT EXISTS echeances (
  id                          UUID PRIMARY KEY DEFAULT dinac_uuid(),
  type_echeance               TEXT NOT NULL
                                CHECK (type_echeance IN ('emprunt','pret','abonnement','salaire','fournisseur')),
  libelle                     TEXT NOT NULL,
  devise                      TEXT NOT NULL DEFAULT 'CDF'
                                CHECK (devise IN ('CDF','USD')),
  montant_principal           NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_principal >= 0),
  avec_interet                BOOLEAN NOT NULL DEFAULT FALSE,
  montant_interet             NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_interet >= 0),
  montant_penalite            NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_penalite >= 0),
  compte_principal_id         UUID REFERENCES comptes(id),
  compte_charge_id            UUID REFERENCES comptes(id),
  compte_dette_id             UUID REFERENCES comptes(id),
  compte_charge_interet_id    UUID REFERENCES comptes(id),
  compte_charge_penalite_id   UUID REFERENCES comptes(id),
  compte_dette_accessoire_id  UUID REFERENCES comptes(id),
  date_echeance               DATE NOT NULL,
  date_rappel                 DATE,
  budget_ligne_id             UUID REFERENCES budget_lignes(id),
  rh_paiement_id              UUID REFERENCES rh_paiements(id),
  axe_projet_id               UUID REFERENCES axes_analytiques(id),
  ecriture_constatation_id    UUID REFERENCES ecritures(id),
  regle                       BOOLEAN NOT NULL DEFAULT FALSE,
  notes                       TEXT,
  cree_par                    UUID REFERENCES utilisateurs(id),
  cree_le                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_echeances_date ON echeances(date_echeance);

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

CREATE TABLE IF NOT EXISTS modeles_ecriture (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code            TEXT NOT NULL UNIQUE,
  libelle         TEXT NOT NULL,
  journal_code    TEXT NOT NULL,
  lignes          JSONB NOT NULL,
  axe_projet_id   UUID REFERENCES axes_analytiques(id),
  axe_fonds_id    UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id UUID REFERENCES axes_analytiques(id),
  motif_absence   TEXT,
  cree_par        UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS abonnements_ecriture (
  id               UUID PRIMARY KEY DEFAULT dinac_uuid(),
  libelle          TEXT NOT NULL,
  journal_code     TEXT NOT NULL,
  periodicite      TEXT NOT NULL CHECK (periodicite IN ('mensuel', 'trimestriel', 'annuel')),
  date_prochaine   DATE NOT NULL,
  date_fin         DATE,
  lignes           JSONB NOT NULL,
  axe_projet_id    UUID REFERENCES axes_analytiques(id),
  axe_fonds_id     UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id  UUID REFERENCES axes_analytiques(id),
  motif_absence    TEXT,
  actif            BOOLEAN NOT NULL DEFAULT TRUE,
  cree_par         UUID REFERENCES utilisateurs(id),
  cree_le          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brouillard_ecritures (
  id               UUID PRIMARY KEY DEFAULT dinac_uuid(),
  origine          TEXT NOT NULL CHECK (origine IN ('manuel', 'modele', 'abonnement', 'lot', 'releve', 'extourne')),
  origine_id       UUID,
  journal_code     TEXT NOT NULL,
  date_ecriture    DATE NOT NULL,
  piece            TEXT,
  libelle          TEXT NOT NULL,
  lignes           JSONB NOT NULL,
  axe_projet_id    UUID REFERENCES axes_analytiques(id),
  axe_fonds_id     UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id  UUID REFERENCES axes_analytiques(id),
  motif_absence    TEXT,
  statut           TEXT NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'en_cours', 'valide', 'abandonne')),
  ecriture_id      UUID REFERENCES ecritures(id),
  releve_id        UUID REFERENCES releves_bancaires(id),
  cree_par         UUID REFERENCES utilisateurs(id),
  cree_le          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brouillard_statut ON brouillard_ecritures(statut, date_ecriture);
DROP INDEX IF EXISTS idx_brouillard_releve_ouvert;
CREATE UNIQUE INDEX IF NOT EXISTS idx_brouillard_releve_ouvert
  ON brouillard_ecritures(releve_id)
  WHERE releve_id IS NOT NULL AND statut IN ('brouillon', 'en_cours');

ALTER TABLE brouillard_ecritures DROP CONSTRAINT IF EXISTS brouillard_ecritures_statut_check;
ALTER TABLE brouillard_ecritures
  ADD CONSTRAINT brouillard_ecritures_statut_check
  CHECK (statut IN ('brouillon', 'en_cours', 'valide', 'abandonne'));

ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS piece_jointe_nom TEXT;
ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS piece_jointe_chemin TEXT;
ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS ecriture_change BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS ecriture_reglement BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS reglement JSONB;
ALTER TABLE brouillard_ecritures
  ADD COLUMN IF NOT EXISTS budget_ligne_id UUID REFERENCES budget_lignes(id);
ALTER TABLE brouillard_ecritures
  ADD COLUMN IF NOT EXISTS porte_saisie TEXT;
ALTER TABLE ecritures
  ADD COLUMN IF NOT EXISTS hors_budget BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE modeles_ecriture
  ADD COLUMN IF NOT EXISTS budget_ligne_id UUID REFERENCES budget_lignes(id);
ALTER TABLE abonnements_ecriture
  ADD COLUMN IF NOT EXISTS budget_ligne_id UUID REFERENCES budget_lignes(id);
ALTER TABLE brouillard_ecritures DROP CONSTRAINT IF EXISTS brouillard_ecritures_origine_check;
ALTER TABLE brouillard_ecritures
  ADD CONSTRAINT brouillard_ecritures_origine_check
  CHECK (origine IN ('manuel', 'modele', 'abonnement', 'lot', 'releve', 'extourne'));

CREATE TABLE IF NOT EXISTS utilisateur_journaux (
  utilisateur_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  journal_code   TEXT NOT NULL,
  PRIMARY KEY (utilisateur_id, journal_code)
);

CREATE TABLE IF NOT EXISTS utilisateur_projets (
  utilisateur_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  axe_projet_id  UUID NOT NULL REFERENCES axes_analytiques(id) ON DELETE CASCADE,
  PRIMARY KEY (utilisateur_id, axe_projet_id)
);

ALTER TABLE releves_bancaires ADD COLUMN IF NOT EXISTS devise TEXT;

CREATE TABLE IF NOT EXISTS projet_bailleurs (
  axe_projet_id   UUID NOT NULL REFERENCES axes_analytiques(id) ON DELETE CASCADE,
  axe_bailleur_id UUID NOT NULL REFERENCES axes_analytiques(id) ON DELETE CASCADE,
  PRIMARY KEY (axe_projet_id, axe_bailleur_id)
);

CREATE TABLE IF NOT EXISTS dinac_schema_marque (
  cle     TEXT PRIMARY KEY,
  fait_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS montant_previsionnel_usd NUMERIC(18,2) NOT NULL DEFAULT 0;
ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS type_ligne TEXT;

UPDATE budget_lignes
SET type_ligne = 'ressource'
WHERE type_ligne IS NULL
  AND (
    compte_prefixe ~ '^7'
    OR compte_prefixe ~ '^(101|161|162|163|164|165|462|463|464)'
  );

UPDATE budget_lignes
SET type_ligne = 'depense'
WHERE type_ligne IS NULL
  AND compte_prefixe ~ '^[268]';

ALTER TABLE budget_lignes DROP CONSTRAINT IF EXISTS budget_lignes_type_ligne_check;
ALTER TABLE budget_lignes
  ADD CONSTRAINT budget_lignes_type_ligne_check
  CHECK (type_ligne IS NULL OR type_ligne IN ('ressource', 'depense'));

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

CREATE TABLE IF NOT EXISTS relances_finalisees (
  id               UUID PRIMARY KEY DEFAULT dinac_uuid(),
  origine          TEXT NOT NULL,
  origine_id       TEXT NOT NULL,
  tiers_id         UUID REFERENCES tiers(id),
  devise           TEXT NOT NULL CHECK (devise IN ('CDF', 'USD')),
  montant          NUMERIC(18,2) NOT NULL CHECK (montant > 0),
  date_relance     DATE NOT NULL,
  jours_retard     INTEGER NOT NULL DEFAULT 0 CHECK (jours_retard >= 0),
  texte            TEXT NOT NULL,
  axe_projet_id    UUID REFERENCES axes_analytiques(id),
  budget_ligne_id  UUID REFERENCES budget_lignes(id),
  cree_par         UUID REFERENCES utilisateurs(id),
  cree_le          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_relances_finalisees_origine
  ON relances_finalisees(origine, origine_id, devise);

-- Toujours joué, même si la marque projet_bailleurs_init existe déjà.
-- Aucune suppression, aucune réécriture des écritures.
CREATE TABLE IF NOT EXISTS projet_bailleur_parts (
  exercice_id     UUID NOT NULL REFERENCES exercices(id),
  axe_projet_id   UUID NOT NULL REFERENCES axes_analytiques(id),
  axe_bailleur_id UUID NOT NULL REFERENCES axes_analytiques(id),
  montant_usd     NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_usd >= 0),
  montant_cdf     NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_cdf >= 0),
  PRIMARY KEY (exercice_id, axe_projet_id, axe_bailleur_id)
);

CREATE TABLE IF NOT EXISTS projet_engagements_autorises (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  axe_projet_id   UUID NOT NULL REFERENCES axes_analytiques(id),
  devise          TEXT NOT NULL CHECK (devise IN ('CDF', 'USD')),
  montant         NUMERIC(18,2) NOT NULL CHECK (montant > 0),
  source          TEXT NOT NULL CHECK (source IN ('facture_bailleur', 'somme_decidee')),
  motif           TEXT NOT NULL,
  utilisateur_id  UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS budget_avenants (
  id                                UUID PRIMARY KEY DEFAULT dinac_uuid(),
  budget_ligne_id                   UUID NOT NULL REFERENCES budget_lignes(id),
  statut                            TEXT NOT NULL DEFAULT 'propose'
                                      CHECK (statut IN ('propose', 'valide', 'refuse')),
  motif                             TEXT NOT NULL,
  ancien_montant_previsionnel       NUMERIC(18,2) NOT NULL,
  ancien_montant_previsionnel_usd   NUMERIC(18,2) NOT NULL DEFAULT 0,
  ancien_phase_projet               TEXT,
  ancien_compte_prefixe             TEXT NOT NULL,
  ancien_type_ligne                 TEXT,
  ancien_axe_projet_id              UUID REFERENCES axes_analytiques(id),
  ancien_axe_fonds_id               UUID REFERENCES axes_analytiques(id),
  ancien_axe_bailleur_id            UUID REFERENCES axes_analytiques(id),
  montant_previsionnel              NUMERIC(18,2) NOT NULL,
  montant_previsionnel_usd          NUMERIC(18,2) NOT NULL DEFAULT 0,
  phase_projet                      TEXT,
  compte_prefixe                    TEXT NOT NULL,
  type_ligne                        TEXT,
  axe_projet_id                     UUID REFERENCES axes_analytiques(id),
  axe_fonds_id                      UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id                   UUID REFERENCES axes_analytiques(id),
  valide_par                        TEXT
                                      CHECK (valide_par IS NULL OR valide_par IN ('bailleur', 'ordonnateur')),
  propose_par                       UUID REFERENCES utilisateurs(id),
  decide_par                        UUID REFERENCES utilisateurs(id),
  cree_le                           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decide_le                         TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS rh_ordres_paiement (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  periode         TEXT NOT NULL,
  total_usd       NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_cdf       NUMERIC(18,2) NOT NULL DEFAULT 0,
  statut          TEXT NOT NULL DEFAULT 'prepare'
                    CHECK (statut IN ('prepare', 'envoye', 'lie')),
  lignes          JSONB NOT NULL DEFAULT '[]'::jsonb,
  cree_par        UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE rh_ordres_paiement
  ADD COLUMN IF NOT EXISTS axe_projet_id UUID REFERENCES axes_analytiques(id);

-- Toujours joué, même si la marque projet_bailleurs_init existe déjà.
-- La table a pu être créée à 7 colonnes avant le rapport et le choix des fonds.
CREATE TABLE IF NOT EXISTS projet_clotures (
  id                  UUID PRIMARY KEY DEFAULT dinac_uuid(),
  axe_projet_id       UUID NOT NULL REFERENCES axes_analytiques(id),
  date_cloture        DATE NOT NULL,
  utilisateur_id      UUID REFERENCES utilisateurs(id),
  motif               TEXT,
  pieces              JSONB NOT NULL DEFAULT '[]'::jsonb,
  cree_le             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projet_clotures_projet
  ON projet_clotures(axe_projet_id, cree_le);
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS rapport JSONB;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS choix_fonds TEXT;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS accord_bailleur TEXT;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS projet_cible_id UUID REFERENCES axes_analytiques(id);
`;

/** Rattachement initial, une seule fois. N’invente aucun fonds. */
const BACKFILL_PROJET_BAILLEURS_SQL = `
INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
SELECT DISTINCT l.axe_projet_id, l.axe_bailleur_id
FROM lignes_ecriture l
JOIN axes_analytiques p ON p.id = l.axe_projet_id AND p.type_axe = 'projet'
JOIN axes_analytiques b ON b.id = l.axe_bailleur_id AND b.type_axe = 'bailleur'
WHERE l.axe_projet_id IS NOT NULL
  AND l.axe_bailleur_id IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
SELECT p.id, b.id
FROM axes_analytiques p
JOIN axes_analytiques b ON b.code = 'BAIL-DINAC' AND b.type_axe = 'bailleur'
WHERE p.code = 'PRJ-DN03' AND p.type_axe = 'projet'
  AND NOT EXISTS (
    SELECT 1 FROM projet_bailleurs pb WHERE pb.axe_projet_id = p.id
  )
ON CONFLICT DO NOTHING;

INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
SELECT p.id, b.id
FROM axes_analytiques p
JOIN axes_analytiques b ON b.type_axe = 'bailleur'
  AND b.code = CASE
    WHEN EXISTS (
      SELECT 1 FROM axes_analytiques x
      WHERE x.code = 'BAIL-UNESCO' AND x.type_axe = 'bailleur'
    ) THEN 'BAIL-UNESCO'
    ELSE 'BAIL-DINAC'
  END
WHERE p.type_axe = 'projet'
  AND NOT EXISTS (
    SELECT 1 FROM projet_bailleurs pb WHERE pb.axe_projet_id = p.id
  )
ON CONFLICT DO NOTHING;

INSERT INTO dinac_schema_marque (cle)
VALUES ('projet_bailleurs_init')
ON CONFLICT (cle) DO NOTHING;

ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_ouverture DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_debut_preparation DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_debut_execution DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_fin DATE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS clos BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS date_cloture DATE;

ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS phase_projet TEXT;
ALTER TABLE budget_lignes DROP CONSTRAINT IF EXISTS budget_lignes_phase_projet_check;
ALTER TABLE budget_lignes
  ADD CONSTRAINT budget_lignes_phase_projet_check
  CHECK (
    phase_projet IS NULL
    OR phase_projet IN ('preparation', 'execution')
  );

UPDATE budget_lignes
SET phase_projet = 'execution'
WHERE type_ligne = 'depense'
  AND phase_projet IS NULL;

CREATE TABLE IF NOT EXISTS projet_prorogations (
  id                  UUID PRIMARY KEY DEFAULT dinac_uuid(),
  axe_projet_id       UUID NOT NULL REFERENCES axes_analytiques(id),
  ancienne_date_fin   DATE NOT NULL,
  nouvelle_date_fin   DATE NOT NULL,
  motif               TEXT NOT NULL,
  utilisateur_id      UUID REFERENCES utilisateurs(id),
  cree_le             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projet_prorogations_projet
  ON projet_prorogations(axe_projet_id, cree_le);

CREATE TABLE IF NOT EXISTS projet_engagements_autorises (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  axe_projet_id   UUID NOT NULL REFERENCES axes_analytiques(id),
  devise          TEXT NOT NULL CHECK (devise IN ('CDF', 'USD')),
  montant         NUMERIC(18,2) NOT NULL CHECK (montant > 0),
  source          TEXT NOT NULL CHECK (source IN ('facture_bailleur', 'somme_decidee')),
  motif           TEXT NOT NULL,
  utilisateur_id  UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projet_engagements_autorises_projet
  ON projet_engagements_autorises(axe_projet_id, devise, cree_le);

CREATE TABLE IF NOT EXISTS projet_clotures (
  id                  UUID PRIMARY KEY DEFAULT dinac_uuid(),
  axe_projet_id       UUID NOT NULL REFERENCES axes_analytiques(id),
  date_cloture        DATE NOT NULL,
  utilisateur_id      UUID REFERENCES utilisateurs(id),
  motif               TEXT,
  pieces              JSONB NOT NULL DEFAULT '[]'::jsonb,
  cree_le             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projet_clotures_projet
  ON projet_clotures(axe_projet_id, cree_le);
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS rapport JSONB;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS choix_fonds TEXT;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS accord_bailleur TEXT;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS projet_cible_id UUID REFERENCES axes_analytiques(id);

ALTER TABLE rh_parametres
  ALTER COLUMN valeur_num TYPE NUMERIC(18,6);
ALTER TABLE rh_agents
  ADD COLUMN IF NOT EXISTS devise TEXT NOT NULL DEFAULT 'CDF';
ALTER TABLE rh_paiements DROP CONSTRAINT IF EXISTS rh_paiements_type_element_check;
ALTER TABLE rh_paiements
  ADD CONSTRAINT rh_paiements_type_element_check
  CHECK (type_element IN ('salaire', 'prime', 'autre', 'acompte', 'rappel'));
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'rh_paiements'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%montant%'
  LOOP
    EXECUTE format('ALTER TABLE rh_paiements DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;
ALTER TABLE rh_paiements
  ADD CONSTRAINT rh_paiements_montant_check CHECK (montant >= 0);
ALTER TABLE rh_paiements
  ADD COLUMN IF NOT EXISTS bulletin_id UUID;
ALTER TABLE rh_paiements
  ADD COLUMN IF NOT EXISTS devise TEXT NOT NULL DEFAULT 'CDF';

CREATE TABLE IF NOT EXISTS rh_bulletins (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  agent_id        UUID NOT NULL REFERENCES rh_agents(id) ON DELETE RESTRICT,
  periode         TEXT NOT NULL,
  statut          TEXT NOT NULL DEFAULT 'prepare'
                    CHECK (statut IN ('prepare', 'valide', 'paye', 'annule')),
  jours_pointes   NUMERIC(8,2) NOT NULL DEFAULT 26,
  devise          TEXT NOT NULL DEFAULT 'CDF',
  brut            NUMERIC(18,2) NOT NULL DEFAULT 0,
  assiette        NUMERIC(18,2) NOT NULL DEFAULT 0,
  cnss_salarie    NUMERIC(18,2) NOT NULL DEFAULT 0,
  cnss_employeur  NUMERIC(18,2) NOT NULL DEFAULT 0,
  inpp            NUMERIC(18,2) NOT NULL DEFAULT 0,
  onem            NUMERIC(18,2) NOT NULL DEFAULT 0,
  irpp            NUMERIC(18,2) NOT NULL DEFAULT 0,
  acomptes        NUMERIC(18,2) NOT NULL DEFAULT 0,
  net_a_payer     NUMERIC(18,2) NOT NULL DEFAULT 0,
  snapshot        JSONB NOT NULL DEFAULT '{}'::jsonb,
  paiement_id     UUID REFERENCES rh_paiements(id),
  valide_le       TIMESTAMPTZ,
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (agent_id, periode)
);
CREATE INDEX IF NOT EXISTS idx_rh_bulletins_periode ON rh_bulletins(periode);

CREATE TABLE IF NOT EXISTS rh_periodes_paie (
  periode       TEXT PRIMARY KEY,
  statut        TEXT NOT NULL DEFAULT 'ouverte'
                  CHECK (statut IN ('ouverte', 'close')),
  cloture_le    TIMESTAMPTZ,
  cloture_par   UUID REFERENCES utilisateurs(id),
  notes         TEXT
);

CREATE TABLE IF NOT EXISTS rh_historique_bases (
  id                   UUID PRIMARY KEY DEFAULT dinac_uuid(),
  agent_id             UUID NOT NULL REFERENCES rh_agents(id) ON DELETE CASCADE,
  salaire_base_jour    NUMERIC(18,2),
  salaire_base_mois    NUMERIC(18,2),
  indemnite_logement   NUMERIC(18,2),
  indemnite_transport  NUMERIC(18,2),
  bareme_id            UUID,
  devise               TEXT,
  motif                TEXT,
  utilisateur_id       UUID REFERENCES utilisateurs(id),
  cree_le              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rh_hist_bases_agent ON rh_historique_bases(agent_id, cree_le DESC);

CREATE TABLE IF NOT EXISTS rh_ordres_paiement (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  periode         TEXT NOT NULL,
  total_usd       NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_cdf       NUMERIC(18,2) NOT NULL DEFAULT 0,
  statut          TEXT NOT NULL DEFAULT 'prepare'
                    CHECK (statut IN ('prepare', 'envoye', 'lie')),
  lignes          JSONB NOT NULL DEFAULT '[]'::jsonb,
  cree_par        UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE rh_ordres_paiement
  ADD COLUMN IF NOT EXISTS axe_projet_id UUID REFERENCES axes_analytiques(id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_parametres' AND column_name = 'livre'
  ) THEN
    INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes, livre)
    SELECT v.cle, v.libelle, v.valeur, 'CDF', v.notes, 'exercice'
    FROM (VALUES
      ('cnss_salarie', 'CNSS salarié', 0.05::numeric, 'Décret 18/041 : 5 % pensions, à charge du travailleur.'),
      ('cnss_employeur', 'CNSS employeur', 0.13::numeric, 'Décret 18/041 : 5 % pensions + 6,5 % familles + 1,5 % risques.'),
      ('inpp', 'INPP employeur', 0.02::numeric, 'Taux paramétrable. Arrêté 2006 encore listé ; arrêté 2025 non lu en entier.'),
      ('onem', 'ONEM employeur', 0.005::numeric, 'Arrêté 028/2025 : 0,5 % de la rémunération mensuelle.'),
      ('assiette_hors_indemnites', 'Assiette hors logement et transport', 1::numeric, '1 = oui (Code du travail art. 7, litera h). 0 = brut entier.'),
      ('irpp_plafond_pct', 'Plafond IRPP', 0.30::numeric, 'DGI : l’impôt ne peut dépasser 30 % de la base.')
    ) AS v(cle, libelle, valeur, notes)
    WHERE NOT EXISTS (
      SELECT 1 FROM rh_parametres p WHERE p.cle = v.cle AND p.livre = 'exercice'
    );
    UPDATE rh_parametres
    SET valeur_num = 0.005, modifie_le = NOW()
    WHERE cle = 'onem'
      AND livre = 'exercice'
      AND valeur_num = 0.01
      AND notes ILIKE '%0,5 %';
  ELSE
    INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes)
    VALUES
      ('cnss_salarie', 'CNSS salarié', 0.05, 'CDF', 'Décret 18/041 : 5 % pensions, à charge du travailleur.'),
      ('cnss_employeur', 'CNSS employeur', 0.13, 'CDF', 'Décret 18/041 : 5 % pensions + 6,5 % familles + 1,5 % risques.'),
      ('inpp', 'INPP employeur', 0.02, 'CDF', 'Taux paramétrable. Arrêté 2006 encore listé ; arrêté 2025 non lu en entier.'),
      ('onem', 'ONEM employeur', 0.005, 'CDF', 'Arrêté 028/2025 : 0,5 % de la rémunération mensuelle.'),
      ('assiette_hors_indemnites', 'Assiette hors logement et transport', 1, 'CDF', '1 = oui (Code du travail art. 7, litera h). 0 = brut entier.'),
      ('irpp_plafond_pct', 'Plafond IRPP', 0.30, 'CDF', 'DGI : l’impôt ne peut dépasser 30 % de la base.')
    ON CONFLICT (cle) DO NOTHING;
    UPDATE rh_parametres
    SET valeur_num = 0.005, modifie_le = NOW()
    WHERE cle = 'onem'
      AND valeur_num = 0.01
      AND notes ILIKE '%0,5 %';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS budget_avenants (
  id                                UUID PRIMARY KEY DEFAULT dinac_uuid(),
  budget_ligne_id                   UUID NOT NULL REFERENCES budget_lignes(id),
  statut                            TEXT NOT NULL DEFAULT 'propose'
                                      CHECK (statut IN ('propose', 'valide', 'refuse')),
  motif                             TEXT NOT NULL,
  ancien_montant_previsionnel       NUMERIC(18,2) NOT NULL,
  ancien_montant_previsionnel_usd   NUMERIC(18,2) NOT NULL DEFAULT 0,
  ancien_phase_projet               TEXT,
  ancien_compte_prefixe             TEXT NOT NULL,
  ancien_type_ligne                 TEXT,
  ancien_axe_projet_id              UUID REFERENCES axes_analytiques(id),
  ancien_axe_fonds_id               UUID REFERENCES axes_analytiques(id),
  ancien_axe_bailleur_id            UUID REFERENCES axes_analytiques(id),
  montant_previsionnel              NUMERIC(18,2) NOT NULL,
  montant_previsionnel_usd          NUMERIC(18,2) NOT NULL DEFAULT 0,
  phase_projet                      TEXT,
  compte_prefixe                    TEXT NOT NULL,
  type_ligne                        TEXT,
  axe_projet_id                     UUID REFERENCES axes_analytiques(id),
  axe_fonds_id                      UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id                   UUID REFERENCES axes_analytiques(id),
  valide_par                        TEXT
                                      CHECK (valide_par IS NULL OR valide_par IN ('bailleur', 'ordonnateur')),
  propose_par                       UUID REFERENCES utilisateurs(id),
  decide_par                        UUID REFERENCES utilisateurs(id),
  cree_le                           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decide_le                         TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_budget_avenants_propose
  ON budget_avenants (budget_ligne_id)
  WHERE statut = 'propose';
CREATE INDEX IF NOT EXISTS idx_budget_avenants_ligne
  ON budget_avenants (budget_ligne_id, cree_le);
`;

export async function ensureSycebnlSchema(): Promise<void> {
  if (ensured) return;
  if (ensuring) {
    await ensuring;
    return;
  }
  ensuring = runWithLivreBypass(async () => {
    await query(ENSURE_SQL);
    const marque = await query<{ cle: string }>(
      `SELECT cle FROM dinac_schema_marque WHERE cle = 'projet_bailleurs_init'`
    );
    if (!marque.rows[0]) {
      await query(BACKFILL_PROJET_BAILLEURS_SQL);
    }
    await query(LIVRES_SCHEMA_SQL);
    const livresVierges = await query<{ cle: string }>(
      `SELECT cle FROM dinac_schema_marque WHERE cle = 'livres_reel_vierge_init'`
    );
    if (!livresVierges.rows[0]) {
      await query(LIVRES_REEL_VIERGE_SQL);
      await query(
        `INSERT INTO dinac_schema_marque (cle) VALUES ('livres_reel_vierge_init')
         ON CONFLICT (cle) DO NOTHING`
      );
    }
    ensured = true;
  });
  try {
    await ensuring;
  } finally {
    ensuring = null;
  }
}
