-- DINAC Comptable — schéma MVP (PostgreSQL)
-- Modules 1–11 : tables socle + stubs prêts pour extension

-- cPanel/Verpex : pgcrypto souvent absent — UUID sans extension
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

CREATE TYPE role_utilisateur AS ENUM (
  'administrateur',
  'validateur',
  'saisie',
  'tresorerie',
  'consultation'
);

CREATE TABLE utilisateurs (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  login         TEXT NOT NULL UNIQUE,
  nom_complet   TEXT NOT NULL,
  mot_de_passe  TEXT,
  role          role_utilisateur NOT NULL,
  actif         BOOLEAN NOT NULL DEFAULT TRUE,
  email         TEXT,
  google_sub    TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'password'
                CHECK (auth_provider IN ('password', 'google')),
  inscription_statut TEXT NOT NULL DEFAULT 'actif'
                CHECK (inscription_statut IN ('en_attente', 'actif', 'refuse')),
  cree_le       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_utilisateurs_google_sub
  ON utilisateurs (google_sub) WHERE google_sub IS NOT NULL;
CREATE UNIQUE INDEX idx_utilisateurs_email_lower
  ON utilisateurs (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE sessions (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  utilisateur_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  jeton         TEXT NOT NULL UNIQUE,
  expire_le     TIMESTAMPTZ NOT NULL,
  client_categorie TEXT NOT NULL DEFAULT 'web'
                   CHECK (client_categorie IN ('web', 'windows', 'android')),
  cree_le       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (utilisateur_id, client_categorie)
);

CREATE TABLE exercices (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code          TEXT NOT NULL UNIQUE,
  libelle       TEXT NOT NULL,
  date_debut    DATE NOT NULL,
  date_fin      DATE NOT NULL,
  cloture       BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE journaux (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code          TEXT NOT NULL UNIQUE,
  libelle       TEXT NOT NULL,
  type_journal  TEXT NOT NULL DEFAULT 'OD'
);

-- Module 1 — Plan comptable
CREATE TABLE comptes (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  numero        TEXT NOT NULL UNIQUE,
  libelle       TEXT NOT NULL,
  classe        SMALLINT NOT NULL CHECK (classe BETWEEN 1 AND 8),
  type_compte   TEXT NOT NULL CHECK (type_compte IN ('actif','passif','charge','produit','hors_bilan')),
  sens_solde    TEXT NOT NULL CHECK (sens_solde IN ('debiteur','crediteur')),
  actif         BOOLEAN NOT NULL DEFAULT TRUE,
  referentiel   TEXT NOT NULL DEFAULT 'SYCEBNL',
  autorise_saisie BOOLEAN NOT NULL DEFAULT TRUE,
  compte_systeme BOOLEAN NOT NULL DEFAULT FALSE,
  -- NULL = parent bi-devises (pas de saisie) ; défaut CDF pour feuilles
  devise        TEXT DEFAULT 'CDF' CHECK (devise IS NULL OR devise IN ('CDF', 'USD')),
  parent_id     UUID REFERENCES comptes(id),
  cree_par      UUID REFERENCES utilisateurs(id),
  cree_le       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_comptes_parent ON comptes(parent_id);

-- Module 2 — Partie double (écriture + lignes)
CREATE TABLE ecritures (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  exercice_id   UUID NOT NULL REFERENCES exercices(id),
  journal_id    UUID NOT NULL REFERENCES journaux(id),
  numero        INTEGER NOT NULL,
  date_ecriture DATE NOT NULL,
  piece         TEXT,
  libelle       TEXT NOT NULL,
  validee       BOOLEAN NOT NULL DEFAULT FALSE,
  cree_par      UUID NOT NULL REFERENCES utilisateurs(id),
  cree_le       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exercice_id, journal_id, numero)
);

CREATE TABLE lignes_ecriture (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  ecriture_id   UUID NOT NULL REFERENCES ecritures(id) ON DELETE CASCADE,
  compte_id     UUID NOT NULL REFERENCES comptes(id),
  libelle       TEXT,
  debit         NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit        NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  tiers_id      UUID,
  lettrage      TEXT,
  pointe        BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT ligne_sens_unique CHECK (
    (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
  )
);

CREATE INDEX idx_lignes_compte ON lignes_ecriture(compte_id);
CREATE INDEX idx_ecritures_date ON ecritures(date_ecriture);

-- Module 6 — Auxiliaire (tiers)
CREATE TABLE tiers (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code          TEXT NOT NULL UNIQUE,
  nom           TEXT NOT NULL,
  type_tiers    TEXT NOT NULL CHECK (type_tiers IN ('fournisseur','client','autre','agent','prestataire')),
  compte_id     UUID REFERENCES comptes(id),
  telephone     TEXT,
  email         TEXT,
  actif         BOOLEAN NOT NULL DEFAULT TRUE
);

ALTER TABLE lignes_ecriture
  ADD CONSTRAINT lignes_ecriture_tiers_id_fkey
  FOREIGN KEY (tiers_id) REFERENCES tiers(id);

CREATE INDEX idx_lignes_tiers ON lignes_ecriture(tiers_id);

-- Module 7 — Banque / rapprochement
CREATE TABLE comptes_bancaires (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code          TEXT NOT NULL UNIQUE,
  libelle       TEXT NOT NULL,
  compte_id     UUID REFERENCES comptes(id),
  iban          TEXT
);

CREATE TABLE releves_bancaires (
  id                 UUID PRIMARY KEY DEFAULT dinac_uuid(),
  compte_bancaire_id UUID NOT NULL REFERENCES comptes_bancaires(id) ON DELETE CASCADE,
  date_operation     DATE NOT NULL,
  libelle            TEXT NOT NULL,
  montant            NUMERIC(18,2) NOT NULL,
  pointe             BOOLEAN NOT NULL DEFAULT FALSE,
  ligne_ecriture_id  UUID REFERENCES lignes_ecriture(id),
  cree_le            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Module 10 — Traçabilité
CREATE TABLE journal_audit (
  id            BIGSERIAL PRIMARY KEY,
  utilisateur_id UUID REFERENCES utilisateurs(id),
  action        TEXT NOT NULL,
  entite        TEXT NOT NULL,
  entite_id     TEXT,
  detail        JSONB,
  cree_le       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION verifier_equilibre_ecriture(p_ecriture_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
  v_debit NUMERIC(18,2);
  v_credit NUMERIC(18,2);
BEGIN
  SELECT COALESCE(SUM(debit),0), COALESCE(SUM(credit),0)
    INTO v_debit, v_credit
  FROM lignes_ecriture
  WHERE ecriture_id = p_ecriture_id;
  RETURN v_debit = v_credit AND v_debit > 0;
END;
$$;
