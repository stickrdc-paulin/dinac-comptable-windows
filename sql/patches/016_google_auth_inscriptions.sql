-- Gmail OAuth + demandes d’inscription (validation Ordonnateur obligatoire)
-- + suivi sessions par catégorie d’appareil (web | windows | android).

ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS email TEXT;

ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS google_sub TEXT;

ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'password';

ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS inscription_statut TEXT NOT NULL DEFAULT 'actif';

-- Comptes Gmail : pas de mot de passe utilisable (jamais le mot de passe Gmail).
ALTER TABLE utilisateurs
  ALTER COLUMN mot_de_passe DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'utilisateurs_auth_provider_check'
  ) THEN
    ALTER TABLE utilisateurs
      ADD CONSTRAINT utilisateurs_auth_provider_check
      CHECK (auth_provider IN ('password', 'google'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'utilisateurs_inscription_statut_check'
  ) THEN
    ALTER TABLE utilisateurs
      ADD CONSTRAINT utilisateurs_inscription_statut_check
      CHECK (inscription_statut IN ('en_attente', 'actif', 'refuse'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_utilisateurs_google_sub
  ON utilisateurs (google_sub)
  WHERE google_sub IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_utilisateurs_email_lower
  ON utilisateurs (lower(email))
  WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_utilisateurs_inscription_attente
  ON utilisateurs (cree_le DESC)
  WHERE inscription_statut = 'en_attente';

-- Comptes déjà présents = opérationnels.
UPDATE utilisateurs
SET inscription_statut = 'actif',
    auth_provider = COALESCE(NULLIF(auth_provider, ''), 'password')
WHERE inscription_statut IS NULL
   OR inscription_statut = ''
   OR (actif = TRUE AND inscription_statut <> 'actif');

-- Sessions : catégorie d’appareil (max 2 sessions, catégories distinctes).
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS client_categorie TEXT NOT NULL DEFAULT 'web';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sessions_client_categorie_check'
  ) THEN
    ALTER TABLE sessions
      ADD CONSTRAINT sessions_client_categorie_check
      CHECK (client_categorie IN ('web', 'windows', 'android'));
  END IF;
END $$;

-- Purge expirées + dédoublonnage avant index unique (une session / catégorie).
DELETE FROM sessions WHERE expire_le <= NOW();

DELETE FROM sessions s
USING sessions s2
WHERE s.utilisateur_id = s2.utilisateur_id
  AND s.client_categorie = s2.client_categorie
  AND s.cree_le < s2.cree_le;

-- Au plus 2 sessions restantes par utilisateur (garde les 2 plus récentes).
DELETE FROM sessions s
WHERE s.id IN (
  SELECT id FROM (
    SELECT id,
           ROW_NUMBER() OVER (
             PARTITION BY utilisateur_id ORDER BY cree_le DESC
           ) AS rn
    FROM sessions
  ) t
  WHERE t.rn > 2
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_expire
  ON sessions (utilisateur_id, expire_le);

-- Une seule session par catégorie d’appareil.
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_user_categorie
  ON sessions (utilisateur_id, client_categorie);
