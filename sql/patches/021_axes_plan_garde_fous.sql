-- 0.1.14 : rattacher les lignes historiques sans axe ; verrouiller le plan.
-- Aucune écriture n’est créée ici (canal journal unique).
-- La contrepassation 702 orpheline se saisit ensuite dans le journal
-- (D 702 / C 462), uniquement sur des comptes du plan.

-- Axe projet obligatoire à l’avenir : rattacher l’historique au projet DINAC.
UPDATE lignes_ecriture l
SET axe_projet_id = a.id
FROM axes_analytiques a
WHERE l.axe_projet_id IS NULL
  AND a.code = 'PRJ-DN03'
  AND a.type_axe = 'projet'
  AND a.actif = TRUE;

-- Filet : si PRJ-DN03 absent, rattacher au seul projet actif s’il n’y en a qu’un.
UPDATE lignes_ecriture l
SET axe_projet_id = seul.id
FROM (
  SELECT id FROM axes_analytiques
  WHERE type_axe = 'projet' AND actif = TRUE
) seul
WHERE l.axe_projet_id IS NULL
  AND (SELECT COUNT(*) FROM axes_analytiques WHERE type_axe = 'projet' AND actif = TRUE) = 1;

-- Aucune ligne hors plan (compte fantôme).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM lignes_ecriture l
    LEFT JOIN comptes c ON c.id = l.compte_id
    WHERE c.id IS NULL
  ) THEN
    RAISE EXCEPTION 'LIGNES_HORS_PLAN: une ligne pointe vers un compte absent du plan';
  END IF;
END $$;

-- Trigger : toute ligne future doit viser un compte du plan.
CREATE OR REPLACE FUNCTION dinac_ligne_compte_dans_plan()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.compte_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM comptes c WHERE c.id = NEW.compte_id
  ) THEN
    RAISE EXCEPTION 'COMPTE_HORS_PLAN';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ligne_compte_dans_plan ON lignes_ecriture;
CREATE TRIGGER trg_ligne_compte_dans_plan
  BEFORE INSERT OR UPDATE OF compte_id ON lignes_ecriture
  FOR EACH ROW
  EXECUTE PROCEDURE dinac_ligne_compte_dans_plan();
