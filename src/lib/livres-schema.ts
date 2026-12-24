/**
 * Schéma des deux livres. Idempotent. Ne change ni montants, ni rôles,
 * ni affectations. La pièce et les exercices déjà ouverts restent ouverts.
 */
export const LIVRES_SCHEMA_SQL = `
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS livre TEXT;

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
SET livre = 'reel'
WHERE type_axe = 'projet' AND upper(code) = 'PRJ-DN03';

UPDATE axes_analytiques
SET livre = 'exercice'
WHERE type_axe = 'projet'
  AND upper(code) IN (
    'PRJ-ESSAI-LOGICIEL',
    'PRJ-ESSAI-CLOTURE',
    'PRJ-PANNEAUX-2026',
    'PRJ-ECOLES-2025',
    'PADI',
    '001',
    '78958',
    'TAS',
    '8999PEQ'
  );

UPDATE axes_analytiques
SET livre = 'exercice'
WHERE type_axe = 'projet' AND (livre IS NULL OR livre = '');

UPDATE axes_analytiques
SET livre = 'exercice'
WHERE type_axe <> 'projet' AND (livre IS NULL OR livre = '');

UPDATE ecritures e
SET livre = 'reel'
WHERE (e.livre IS NULL OR e.livre = '')
  AND EXISTS (
    SELECT 1
    FROM lignes_ecriture l
    JOIN axes_analytiques a ON a.id = l.axe_projet_id
    WHERE l.ecriture_id = e.id
      AND a.type_axe = 'projet'
      AND a.livre = 'reel'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM lignes_ecriture l
    JOIN axes_analytiques a ON a.id = l.axe_projet_id
    WHERE l.ecriture_id = e.id
      AND a.type_axe = 'projet'
      AND COALESCE(a.livre, 'exercice') <> 'reel'
  );

UPDATE ecritures
SET livre = 'exercice'
WHERE livre IS NULL OR livre = '';

UPDATE lignes_ecriture l
SET livre = e.livre
FROM ecritures e
WHERE l.ecriture_id = e.id
  AND (l.livre IS NULL OR l.livre = '' OR l.livre <> e.livre);

UPDATE brouillard_ecritures b
SET livre = COALESCE(
  (SELECT a.livre FROM axes_analytiques a WHERE a.id = b.axe_projet_id),
  'exercice'
)
WHERE b.livre IS NULL OR b.livre = '';

UPDATE budget_lignes bl
SET livre = COALESCE(
  (SELECT a.livre FROM axes_analytiques a WHERE a.id = bl.axe_projet_id),
  'exercice'
)
WHERE bl.livre IS NULL OR bl.livre = '';

UPDATE releves_bancaires rb
SET livre = COALESCE(
  (
    SELECT l.livre
    FROM lignes_ecriture l
    WHERE l.id = rb.ligne_ecriture_id
  ),
  'exercice'
)
WHERE rb.livre IS NULL OR rb.livre = '';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'rh_paiements' AND column_name = 'livre'
  ) THEN
    UPDATE rh_paiements p
    SET livre = COALESCE(
      (SELECT e.livre FROM ecritures e WHERE e.id = p.ecriture_id),
      'exercice'
    )
    WHERE p.livre IS NULL OR p.livre = '';
  END IF;
EXCEPTION
  WHEN undefined_column THEN
    NULL;
END $$;

UPDATE sessions s
SET livre = CASE
  WHEN lower(u.login) IN ('admin', 'validateur', 'saisie1', 'tresorerie', 'lecture')
    THEN 'exercice'
  ELSE 'reel'
END
FROM utilisateurs u
WHERE s.utilisateur_id = u.id
  AND (s.livre IS NULL OR s.livre = '');

ALTER TABLE sessions
  ALTER COLUMN livre SET DEFAULT 'reel';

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
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION dinac_stamp_livre_projet()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.type_axe = 'projet' THEN
    IF dinac_rls_bypass() THEN
      IF NEW.livre IS NULL OR NEW.livre = '' THEN
        NEW.livre := COALESCE(dinac_livre_courant(), 'exercice');
      END IF;
    ELSE
      NEW.livre := COALESCE(dinac_livre_courant(), NEW.livre, 'exercice');
    END IF;
  ELSIF NEW.livre IS NULL OR NEW.livre = '' THEN
    NEW.livre := 'exercice';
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

ALTER TABLE axes_analytiques ENABLE ROW LEVEL SECURITY;
ALTER TABLE axes_analytiques FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS dinac_livre_isolation ON axes_analytiques;
CREATE POLICY dinac_livre_isolation ON axes_analytiques
  USING (
    dinac_rls_bypass()
    OR type_axe <> 'projet'
    OR livre = dinac_livre_courant()
  )
  WITH CHECK (
    dinac_rls_bypass()
    OR type_axe <> 'projet'
    OR livre = dinac_livre_courant()
  );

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
`;
