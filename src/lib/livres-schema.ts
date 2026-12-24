/**
 * Schéma des deux livres. Idempotent. Ne change ni montants, ni rôles,
 * ni affectations. La pièce et les exercices déjà ouverts restent ouverts.
 */
export const LIVRES_SCHEMA_SQL = `
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS livre TEXT;

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS livre_declare BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE axes_analytiques
  ADD COLUMN IF NOT EXISTS livre TEXT;

ALTER TABLE ecritures
  ADD COLUMN IF NOT EXISTS livre TEXT;

ALTER TABLE lignes_ecriture
  ADD COLUMN IF NOT EXISTS livre TEXT;

ALTER TABLE brouillard_ecritures
  ADD COLUMN IF NOT EXISTS livre TEXT;

ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS livre TEXT;

ALTER TABLE releves_bancaires
  ADD COLUMN IF NOT EXISTS livre TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_paiements'
  ) THEN
    ALTER TABLE rh_paiements ADD COLUMN IF NOT EXISTS livre TEXT;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS exercice_livres (
  exercice_id                   UUID NOT NULL REFERENCES exercices(id) ON DELETE CASCADE,
  livre                         TEXT NOT NULL CHECK (livre IN ('exercice', 'reel')),
  cloture                       BOOLEAN NOT NULL DEFAULT FALSE,
  journaux_clotures             BOOLEAN NOT NULL DEFAULT FALSE,
  journaux_clotures_le          TIMESTAMPTZ,
  journaux_clotures_par         UUID REFERENCES utilisateurs(id),
  reports_exercice_suivant_id   UUID REFERENCES exercices(id),
  PRIMARY KEY (exercice_id, livre)
);

INSERT INTO exercice_livres (
  exercice_id, livre, cloture, journaux_clotures,
  journaux_clotures_le, journaux_clotures_par, reports_exercice_suivant_id
)
SELECT e.id, v.livre, e.cloture, COALESCE(e.journaux_clotures, FALSE),
       e.journaux_clotures_le, e.journaux_clotures_par, e.reports_exercice_suivant_id
FROM exercices e
CROSS JOIN (VALUES ('exercice'), ('reel')) AS v(livre)
ON CONFLICT (exercice_id, livre) DO NOTHING;

CREATE OR REPLACE FUNCTION dinac_exercice_livres_seed()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO exercice_livres (exercice_id, livre, cloture, journaux_clotures)
  VALUES
    (NEW.id, 'exercice', COALESCE(NEW.cloture, FALSE), COALESCE(NEW.journaux_clotures, FALSE)),
    (NEW.id, 'reel', COALESCE(NEW.cloture, FALSE), COALESCE(NEW.journaux_clotures, FALSE))
  ON CONFLICT (exercice_id, livre) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exercice_livres_seed ON exercices;
CREATE TRIGGER trg_exercice_livres_seed
AFTER INSERT ON exercices
FOR EACH ROW
EXECUTE PROCEDURE dinac_exercice_livres_seed();

CREATE OR REPLACE VIEW exercices_livre AS
SELECT
  e.id,
  e.code,
  e.libelle,
  e.date_debut,
  e.date_fin,
  COALESCE(el.cloture, FALSE) AS cloture,
  COALESCE(el.journaux_clotures, FALSE) AS journaux_clotures,
  el.journaux_clotures_le,
  el.journaux_clotures_par,
  el.reports_exercice_suivant_id
FROM exercices e
LEFT JOIN exercice_livres el
  ON el.exercice_id = e.id
 AND el.livre = NULLIF(current_setting('dinac.livre', true), '');

UPDATE axes_analytiques
SET livre = 'exercice'
WHERE livre IS NULL OR livre = '';

UPDATE ecritures
SET livre = 'exercice'
WHERE livre IS NULL OR livre = '';

UPDATE lignes_ecriture l
SET livre = e.livre
FROM ecritures e
WHERE l.ecriture_id = e.id
  AND (l.livre IS NULL OR l.livre = '' OR l.livre <> e.livre);

UPDATE brouillard_ecritures
SET livre = 'exercice'
WHERE livre IS NULL OR livre = '';

UPDATE budget_lignes
SET livre = 'exercice'
WHERE livre IS NULL OR livre = '';

UPDATE releves_bancaires
SET livre = 'exercice'
WHERE livre IS NULL OR livre = '';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_paiements' AND column_name = 'livre'
  ) THEN
    UPDATE rh_paiements
    SET livre = 'exercice'
    WHERE livre IS NULL OR livre = '';
  END IF;
EXCEPTION
  WHEN undefined_column THEN
    NULL;
END $$;

UPDATE sessions s
SET livre = CASE
  WHEN lower(u.login) IN ('admin', 'validateur', 'saisie1', 'tresorerie', 'lecture')
    THEN 'exercice'
  WHEN s.client_categorie IN ('windows', 'android')
    THEN 'exercice'
  ELSE 'reel'
END
FROM utilisateurs u
WHERE s.utilisateur_id = u.id
  AND (s.livre IS NULL OR s.livre = '');

UPDATE sessions
SET livre_declare = TRUE
WHERE client_categorie = 'web'
  AND livre_declare IS DISTINCT FROM TRUE;

UPDATE sessions
SET livre = 'exercice'
WHERE client_categorie IN ('windows', 'android')
  AND COALESCE(livre_declare, FALSE) = FALSE
  AND livre IS DISTINCT FROM 'exercice';

ALTER TABLE sessions
  ALTER COLUMN livre SET DEFAULT 'exercice';

DO $$
BEGIN
  ALTER TABLE sessions
    ADD CONSTRAINT sessions_livre_check
    CHECK (livre IN ('exercice', 'reel'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE axes_analytiques ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE ecritures ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE lignes_ecriture ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE brouillard_ecritures ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE budget_lignes ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE releves_bancaires ALTER COLUMN livre SET DEFAULT 'exercice';

DO $$
BEGIN
  ALTER TABLE axes_analytiques
    ADD CONSTRAINT axes_analytiques_livre_check
    CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE ecritures
    ADD CONSTRAINT ecritures_livre_check
    CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE lignes_ecriture
    ADD CONSTRAINT lignes_ecriture_livre_check
    CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE ecritures DROP CONSTRAINT IF EXISTS ecritures_exercice_id_journal_id_numero_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ecritures_livre_exercice_journal_numero
  ON ecritures (livre, exercice_id, journal_id, numero);

CREATE OR REPLACE FUNCTION dinac_livre_courant()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('dinac.livre', true), '');
$$;

CREATE OR REPLACE FUNCTION dinac_rls_bypass()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT current_setting('dinac.rls_bypass', true) = 'on';
$$;

CREATE OR REPLACE FUNCTION dinac_livre_declare()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT current_setting('dinac.livre_declare', true) = 'on';
$$;

CREATE OR REPLACE FUNCTION dinac_stamp_livre()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v TEXT;
BEGIN
  IF dinac_rls_bypass() THEN
    IF NEW.livre IS NULL OR NEW.livre = '' THEN
      NEW.livre := COALESCE(dinac_livre_courant(), 'exercice');
    END IF;
    RETURN NEW;
  END IF;
  v := dinac_livre_courant();
  IF v IS NULL THEN
    RAISE EXCEPTION 'LIVRE_REQUIS';
  END IF;
  IF v = 'reel' AND NOT dinac_livre_declare() THEN
    RAISE EXCEPTION 'LIVRE_REEL_REFUSE';
  END IF;
  NEW.livre := v;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION dinac_stamp_livre_ligne()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  SELECT e.livre INTO NEW.livre FROM ecritures e WHERE e.id = NEW.ecriture_id;
  IF NEW.livre IS NULL OR NEW.livre = '' THEN
    NEW.livre := dinac_livre_courant();
  END IF;
  IF NEW.livre IS NULL OR NEW.livre = '' THEN
    RAISE EXCEPTION 'LIVRE_REQUIS';
  END IF;
  IF NEW.livre = 'reel' AND NOT dinac_rls_bypass() AND NOT dinac_livre_declare() THEN
    RAISE EXCEPTION 'LIVRE_REEL_REFUSE';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION dinac_stamp_livre_projet()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF dinac_rls_bypass() THEN
    IF NEW.livre IS NULL OR NEW.livre = '' THEN
      NEW.livre := COALESCE(dinac_livre_courant(), 'exercice');
    END IF;
    RETURN NEW;
  END IF;
  NEW.livre := COALESCE(dinac_livre_courant(), NEW.livre);
  IF NEW.livre IS NULL OR NEW.livre = '' THEN
    RAISE EXCEPTION 'LIVRE_REQUIS';
  END IF;
  IF NEW.livre = 'reel' AND NOT dinac_livre_declare() THEN
    RAISE EXCEPTION 'LIVRE_REEL_REFUSE';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stamp_livre_ecritures ON ecritures;
CREATE TRIGGER trg_stamp_livre_ecritures
BEFORE INSERT OR UPDATE OF livre ON ecritures
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_lignes ON lignes_ecriture;
CREATE TRIGGER trg_stamp_livre_lignes
BEFORE INSERT OR UPDATE OF livre ON lignes_ecriture
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre_ligne();

DROP TRIGGER IF EXISTS trg_stamp_livre_brouillard ON brouillard_ecritures;
CREATE TRIGGER trg_stamp_livre_brouillard
BEFORE INSERT OR UPDATE OF livre ON brouillard_ecritures
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_budget ON budget_lignes;
CREATE TRIGGER trg_stamp_livre_budget
BEFORE INSERT OR UPDATE OF livre ON budget_lignes
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_releves ON releves_bancaires;
CREATE TRIGGER trg_stamp_livre_releves
BEFORE INSERT OR UPDATE OF livre ON releves_bancaires
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_axes ON axes_analytiques;
CREATE TRIGGER trg_stamp_livre_axes
BEFORE INSERT OR UPDATE OF livre, type_axe ON axes_analytiques
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre_projet();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_paiements'
  ) THEN
    DROP TRIGGER IF EXISTS trg_stamp_livre_rh_paiements ON rh_paiements;
    CREATE TRIGGER trg_stamp_livre_rh_paiements
    BEFORE INSERT OR UPDATE OF livre ON rh_paiements
    FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION dinac_activer_rls_livre(p_table TEXT)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', p_table);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', p_table);
  EXECUTE format('DROP POLICY IF EXISTS dinac_livre_isolation ON %I', p_table);
  EXECUTE format(
    'CREATE POLICY dinac_livre_isolation ON %I
       USING (dinac_rls_bypass() OR livre = dinac_livre_courant())
       WITH CHECK (dinac_rls_bypass() OR livre = dinac_livre_courant())',
    p_table
  );
END;
$$;

SELECT dinac_activer_rls_livre('ecritures');
SELECT dinac_activer_rls_livre('lignes_ecriture');
SELECT dinac_activer_rls_livre('brouillard_ecritures');
SELECT dinac_activer_rls_livre('budget_lignes');
SELECT dinac_activer_rls_livre('releves_bancaires');

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_paiements'
  ) THEN
    PERFORM dinac_activer_rls_livre('rh_paiements');
  END IF;
END $$;

SELECT dinac_activer_rls_livre('axes_analytiques');

ALTER TABLE projet_bailleurs ENABLE ROW LEVEL SECURITY;
ALTER TABLE projet_bailleurs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS dinac_livre_isolation ON projet_bailleurs;
CREATE POLICY dinac_livre_isolation ON projet_bailleurs
  USING (
    dinac_rls_bypass()
    OR EXISTS (
      SELECT 1 FROM axes_analytiques a
      WHERE a.id = axe_projet_id
    )
  )
  WITH CHECK (
    dinac_rls_bypass()
    OR EXISTS (
      SELECT 1 FROM axes_analytiques a
      WHERE a.id = axe_projet_id
    )
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'projet_clotures'
  ) THEN
    ALTER TABLE projet_clotures ENABLE ROW LEVEL SECURITY;
    ALTER TABLE projet_clotures FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS dinac_livre_isolation ON projet_clotures;
    CREATE POLICY dinac_livre_isolation ON projet_clotures
      USING (
        dinac_rls_bypass()
        OR EXISTS (
          SELECT 1 FROM axes_analytiques a
          WHERE a.id = axe_projet_id
        )
      )
      WITH CHECK (
        dinac_rls_bypass()
        OR EXISTS (
          SELECT 1 FROM axes_analytiques a
          WHERE a.id = axe_projet_id
        )
      );
  END IF;
END $$;

-- Référentiels encore communs : le livre réel ne voit que ce qui y a été saisi.
ALTER TABLE comptes ADD COLUMN IF NOT EXISTS livre TEXT;
ALTER TABLE journaux ADD COLUMN IF NOT EXISTS livre TEXT;
ALTER TABLE tiers ADD COLUMN IF NOT EXISTS livre TEXT;
ALTER TABLE comptes_bancaires ADD COLUMN IF NOT EXISTS livre TEXT;
ALTER TABLE organisation_profil ADD COLUMN IF NOT EXISTS livre TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_agents'
  ) THEN
    ALTER TABLE rh_agents ADD COLUMN IF NOT EXISTS livre TEXT;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'modeles_ecriture'
  ) THEN
    ALTER TABLE modeles_ecriture ADD COLUMN IF NOT EXISTS livre TEXT;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'abonnements_ecriture'
  ) THEN
    ALTER TABLE abonnements_ecriture ADD COLUMN IF NOT EXISTS livre TEXT;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'echeances'
  ) THEN
    ALTER TABLE echeances ADD COLUMN IF NOT EXISTS livre TEXT;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'relances_finalisees'
  ) THEN
    ALTER TABLE relances_finalisees ADD COLUMN IF NOT EXISTS livre TEXT;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_ordres_paiement'
  ) THEN
    ALTER TABLE rh_ordres_paiement ADD COLUMN IF NOT EXISTS livre TEXT;
  END IF;
END $$;

UPDATE comptes SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
UPDATE journaux SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
UPDATE tiers SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
UPDATE comptes_bancaires SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
UPDATE organisation_profil SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
UPDATE axes_analytiques SET livre = 'exercice' WHERE livre IS NULL OR livre = '';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_agents' AND column_name = 'livre'
  ) THEN
    UPDATE rh_agents SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'modeles_ecriture' AND column_name = 'livre'
  ) THEN
    UPDATE modeles_ecriture SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'abonnements_ecriture' AND column_name = 'livre'
  ) THEN
    UPDATE abonnements_ecriture SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'echeances' AND column_name = 'livre'
  ) THEN
    UPDATE echeances SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'relances_finalisees' AND column_name = 'livre'
  ) THEN
    UPDATE relances_finalisees SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_ordres_paiement' AND column_name = 'livre'
  ) THEN
    UPDATE rh_ordres_paiement SET livre = 'exercice' WHERE livre IS NULL OR livre = '';
  END IF;
END $$;

ALTER TABLE comptes ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE journaux ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE tiers ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE comptes_bancaires ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE organisation_profil ALTER COLUMN livre SET DEFAULT 'exercice';
ALTER TABLE comptes ALTER COLUMN livre SET NOT NULL;
ALTER TABLE journaux ALTER COLUMN livre SET NOT NULL;
ALTER TABLE tiers ALTER COLUMN livre SET NOT NULL;
ALTER TABLE comptes_bancaires ALTER COLUMN livre SET NOT NULL;
ALTER TABLE organisation_profil ALTER COLUMN livre SET NOT NULL;
ALTER TABLE axes_analytiques ALTER COLUMN livre SET NOT NULL;

DO $$
BEGIN
  ALTER TABLE comptes
    ADD CONSTRAINT comptes_livre_check CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE journaux
    ADD CONSTRAINT journaux_livre_check CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE tiers
    ADD CONSTRAINT tiers_livre_check CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE comptes_bancaires
    ADD CONSTRAINT comptes_bancaires_livre_check CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE organisation_profil
    ADD CONSTRAINT organisation_profil_livre_check CHECK (livre IN ('exercice', 'reel'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION dinac_unique_par_livre(p_table TEXT, p_colonne TEXT)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = p_table
      AND c.contype = 'u'
      AND pg_get_constraintdef(c.oid) = format('UNIQUE (%s)', p_colonne)
  LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', p_table, r.conname);
  END LOOP;
  EXECUTE format(
    'CREATE UNIQUE INDEX IF NOT EXISTS %I ON %I (livre, %I)',
    'uq_' || p_table || '_livre_' || p_colonne,
    p_table,
    p_colonne
  );
END;
$$;

SELECT dinac_unique_par_livre('comptes', 'numero');
SELECT dinac_unique_par_livre('journaux', 'code');
SELECT dinac_unique_par_livre('tiers', 'code');
SELECT dinac_unique_par_livre('comptes_bancaires', 'code');
SELECT dinac_unique_par_livre('axes_analytiques', 'code');

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_agents'
  ) THEN
    ALTER TABLE rh_agents ALTER COLUMN livre SET DEFAULT 'exercice';
    ALTER TABLE rh_agents ALTER COLUMN livre SET NOT NULL;
    BEGIN
      ALTER TABLE rh_agents
        ADD CONSTRAINT rh_agents_livre_check CHECK (livre IN ('exercice', 'reel'));
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    PERFORM dinac_unique_par_livre('rh_agents', 'code');
    DROP TRIGGER IF EXISTS trg_stamp_livre_rh_agents ON rh_agents;
    CREATE TRIGGER trg_stamp_livre_rh_agents
    BEFORE INSERT OR UPDATE OF livre ON rh_agents
    FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();
    PERFORM dinac_activer_rls_livre('rh_agents');
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'modeles_ecriture'
  ) THEN
    ALTER TABLE modeles_ecriture ALTER COLUMN livre SET DEFAULT 'exercice';
    ALTER TABLE modeles_ecriture ALTER COLUMN livre SET NOT NULL;
    PERFORM dinac_unique_par_livre('modeles_ecriture', 'code');
    DROP TRIGGER IF EXISTS trg_stamp_livre_modeles ON modeles_ecriture;
    CREATE TRIGGER trg_stamp_livre_modeles
    BEFORE INSERT OR UPDATE OF livre ON modeles_ecriture
    FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();
    PERFORM dinac_activer_rls_livre('modeles_ecriture');
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'abonnements_ecriture'
  ) THEN
    ALTER TABLE abonnements_ecriture ALTER COLUMN livre SET DEFAULT 'exercice';
    DROP TRIGGER IF EXISTS trg_stamp_livre_abonnements ON abonnements_ecriture;
    CREATE TRIGGER trg_stamp_livre_abonnements
    BEFORE INSERT OR UPDATE OF livre ON abonnements_ecriture
    FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();
    PERFORM dinac_activer_rls_livre('abonnements_ecriture');
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'echeances'
  ) THEN
    ALTER TABLE echeances ALTER COLUMN livre SET DEFAULT 'exercice';
    DROP TRIGGER IF EXISTS trg_stamp_livre_echeances ON echeances;
    CREATE TRIGGER trg_stamp_livre_echeances
    BEFORE INSERT OR UPDATE OF livre ON echeances
    FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();
    PERFORM dinac_activer_rls_livre('echeances');
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'relances_finalisees'
  ) THEN
    ALTER TABLE relances_finalisees ALTER COLUMN livre SET DEFAULT 'exercice';
    DROP TRIGGER IF EXISTS trg_stamp_livre_relances ON relances_finalisees;
    CREATE TRIGGER trg_stamp_livre_relances
    BEFORE INSERT OR UPDATE OF livre ON relances_finalisees
    FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();
    PERFORM dinac_activer_rls_livre('relances_finalisees');
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_ordres_paiement'
  ) THEN
    ALTER TABLE rh_ordres_paiement ALTER COLUMN livre SET DEFAULT 'exercice';
    DROP TRIGGER IF EXISTS trg_stamp_livre_rh_ordres ON rh_ordres_paiement;
    CREATE TRIGGER trg_stamp_livre_rh_ordres
    BEFORE INSERT OR UPDATE OF livre ON rh_ordres_paiement
    FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();
    PERFORM dinac_activer_rls_livre('rh_ordres_paiement');
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_bulletins'
  ) THEN
    ALTER TABLE rh_bulletins ENABLE ROW LEVEL SECURITY;
    ALTER TABLE rh_bulletins FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS dinac_livre_isolation ON rh_bulletins;
    CREATE POLICY dinac_livre_isolation ON rh_bulletins
      USING (
        dinac_rls_bypass()
        OR EXISTS (SELECT 1 FROM rh_agents a WHERE a.id = agent_id)
      )
      WITH CHECK (
        dinac_rls_bypass()
        OR EXISTS (SELECT 1 FROM rh_agents a WHERE a.id = agent_id)
      );
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rh_historique_bases'
  ) THEN
    ALTER TABLE rh_historique_bases ENABLE ROW LEVEL SECURITY;
    ALTER TABLE rh_historique_bases FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS dinac_livre_isolation ON rh_historique_bases;
    CREATE POLICY dinac_livre_isolation ON rh_historique_bases
      USING (
        dinac_rls_bypass()
        OR EXISTS (SELECT 1 FROM rh_agents a WHERE a.id = agent_id)
      )
      WITH CHECK (
        dinac_rls_bypass()
        OR EXISTS (SELECT 1 FROM rh_agents a WHERE a.id = agent_id)
      );
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_stamp_livre_comptes ON comptes;
CREATE TRIGGER trg_stamp_livre_comptes
BEFORE INSERT OR UPDATE OF livre ON comptes
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_journaux ON journaux;
CREATE TRIGGER trg_stamp_livre_journaux
BEFORE INSERT OR UPDATE OF livre ON journaux
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_tiers ON tiers;
CREATE TRIGGER trg_stamp_livre_tiers
BEFORE INSERT OR UPDATE OF livre ON tiers
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_banque ON comptes_bancaires;
CREATE TRIGGER trg_stamp_livre_banque
BEFORE INSERT OR UPDATE OF livre ON comptes_bancaires
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_profil ON organisation_profil;
CREATE TRIGGER trg_stamp_livre_profil
BEFORE INSERT OR UPDATE OF livre ON organisation_profil
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

DROP TRIGGER IF EXISTS trg_stamp_livre_axes ON axes_analytiques;
CREATE TRIGGER trg_stamp_livre_axes
BEFORE INSERT OR UPDATE OF livre, type_axe ON axes_analytiques
FOR EACH ROW EXECUTE PROCEDURE dinac_stamp_livre();

SELECT dinac_activer_rls_livre('comptes');
SELECT dinac_activer_rls_livre('journaux');
SELECT dinac_activer_rls_livre('tiers');
SELECT dinac_activer_rls_livre('comptes_bancaires');
SELECT dinac_activer_rls_livre('organisation_profil');

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'projet_bailleur_parts'
  ) THEN
    ALTER TABLE projet_bailleur_parts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE projet_bailleur_parts FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS dinac_livre_isolation ON projet_bailleur_parts;
    CREATE POLICY dinac_livre_isolation ON projet_bailleur_parts
      USING (
        dinac_rls_bypass()
        OR EXISTS (
          SELECT 1 FROM axes_analytiques a
          WHERE a.id = axe_projet_id
        )
      )
      WITH CHECK (
        dinac_rls_bypass()
        OR EXISTS (
          SELECT 1 FROM axes_analytiques a
          WHERE a.id = axe_projet_id
        )
      );
  END IF;
END $$;
`;

/**
 * Une seule fois : les données déjà présentes restent dans le livre d’exercice.
 * Le livre réel commence sans écriture, sans solde et sans projet.
 * Les écritures nouvelles du livre réel ne sont pas déplacées ensuite.
 */
export const LIVRES_REEL_VIERGE_SQL = `
UPDATE axes_analytiques SET livre = 'exercice';
UPDATE ecritures SET livre = 'exercice';
UPDATE lignes_ecriture l
SET livre = e.livre
FROM ecritures e
WHERE l.ecriture_id = e.id;
UPDATE brouillard_ecritures SET livre = 'exercice';
UPDATE budget_lignes SET livre = 'exercice';
UPDATE releves_bancaires SET livre = 'exercice';
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_paiements' AND column_name = 'livre'
  ) THEN
    UPDATE rh_paiements SET livre = 'exercice';
  END IF;
END $$;
`;
