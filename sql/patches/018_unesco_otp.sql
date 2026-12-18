-- Inscription / connexion UNESCO par code secret e-mail.
-- auth_provider accepte aussi 'unesco' (OTP) en plus de password / google.

ALTER TABLE utilisateurs
  DROP CONSTRAINT IF EXISTS utilisateurs_auth_provider_check;

ALTER TABLE utilisateurs
  ADD CONSTRAINT utilisateurs_auth_provider_check
  CHECK (auth_provider IN ('password', 'google', 'unesco'));

CREATE TABLE IF NOT EXISTS auth_codes (
  id UUID PRIMARY KEY DEFAULT dinac_uuid(),
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  nom_complet TEXT,
  client_categorie TEXT NOT NULL DEFAULT 'web',
  tentatives INT NOT NULL DEFAULT 0,
  expire_le TIMESTAMPTZ NOT NULL,
  consomme_le TIMESTAMPTZ,
  cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_codes_email_cree
  ON auth_codes (lower(email), cree_le DESC);

CREATE INDEX IF NOT EXISTS idx_auth_codes_expire
  ON auth_codes (expire_le)
  WHERE consomme_le IS NULL;
