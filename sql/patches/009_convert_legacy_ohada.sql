-- Conversion héritage → plan légal OHADA SYCEBNL (SMT projet)
-- Voir dinac-referentiel-sycebnl/MAPPING_HERITAGE_OHADA.md
-- Idempotent autant que possible.

-- 1) Promouvoir / normaliser 401100 et 411000 dans le plan légal
INSERT INTO comptes (
  numero, libelle, classe, type_compte, sens_solde, referentiel,
  autorise_saisie, compte_systeme, actif
)
SELECT v.numero, v.libelle, v.classe, v.type_compte, v.sens_solde, 'SYCEBNL', TRUE, TRUE, TRUE
FROM (VALUES
  ('401100', 'Fournisseurs — prestataires de services', 4, 'passif', 'crediteur'),
  ('411000', 'Clients et usagers', 4, 'actif', 'debiteur')
) AS v(numero, libelle, classe, type_compte, sens_solde)
WHERE NOT EXISTS (SELECT 1 FROM comptes c WHERE c.numero = v.numero);
UPDATE comptes SET
  libelle = CASE numero
    WHEN '401100' THEN 'Fournisseurs — prestataires de services'
    ELSE 'Clients et usagers'
  END,
  classe = CASE numero WHEN '401100' THEN 4 ELSE 4 END,
  type_compte = CASE numero WHEN '401100' THEN 'passif' ELSE 'actif' END,
  sens_solde = CASE numero WHEN '401100' THEN 'crediteur' ELSE 'debiteur' END,
  referentiel = 'SYCEBNL',
  autorise_saisie = TRUE,
  compte_systeme = TRUE,
  actif = TRUE,
  modifie_le = NOW()
WHERE numero IN ('401100', '411000');

-- 2) Fusion 512000 → 521000 (écritures + comptes bancaires)
DO $$
DECLARE
  id_legacy UUID;
  id_legal UUID;
BEGIN
  SELECT id INTO id_legacy FROM comptes WHERE numero = '512000' LIMIT 1;
  SELECT id INTO id_legal FROM comptes WHERE numero = '521000' LIMIT 1;
  IF id_legacy IS NOT NULL AND id_legal IS NOT NULL AND id_legacy <> id_legal THEN
    UPDATE lignes_ecriture SET compte_id = id_legal WHERE compte_id = id_legacy;
    UPDATE comptes_bancaires SET compte_id = id_legal WHERE compte_id = id_legacy;
    UPDATE tiers SET compte_id = id_legal WHERE compte_id = id_legacy;
    DELETE FROM comptes WHERE id = id_legacy;
  ELSIF id_legacy IS NOT NULL AND id_legal IS NULL THEN
    -- Pas de 521000 : renommer 512000 en 521000
    UPDATE comptes SET
      numero = '521000',
      libelle = 'Banque locale',
      classe = 5,
      type_compte = 'actif',
      sens_solde = 'debiteur',
      referentiel = 'SYCEBNL',
      autorise_saisie = TRUE,
      compte_systeme = TRUE,
      actif = TRUE,
      modifie_le = NOW()
    WHERE id = id_legacy;
  END IF;
END $$;

-- Assurer 521000 légal
INSERT INTO comptes (
  numero, libelle, classe, type_compte, sens_solde, referentiel,
  autorise_saisie, compte_systeme, actif
)
SELECT '521000', 'Banque locale', 5, 'actif', 'debiteur', 'SYCEBNL', TRUE, TRUE, TRUE
WHERE NOT EXISTS (SELECT 1 FROM comptes WHERE numero = '521000');
UPDATE comptes SET
  libelle = 'Banque locale',
  referentiel = 'SYCEBNL',
  autorise_saisie = TRUE,
  compte_systeme = TRUE,
  actif = TRUE,
  modifie_le = NOW()
WHERE numero = '521000';

-- 3) Supprimer comptes smoke / tests hors plan (0 écriture attendu ; sinon on bloque si lignes restantes)
DO $$
DECLARE
  r RECORD;
  n INT;
BEGIN
  FOR r IN
    SELECT id, numero FROM comptes
    WHERE numero IN ('873295', '885922')
       OR (classe = 8 AND libelle ILIKE 'Smoke%')
  LOOP
    SELECT count(*) INTO n FROM lignes_ecriture WHERE compte_id = r.id;
    IF n = 0 THEN
      UPDATE tiers SET compte_id = NULL WHERE compte_id = r.id;
      UPDATE comptes_bancaires SET compte_id = NULL WHERE compte_id = r.id;
      DELETE FROM comptes WHERE id = r.id;
    ELSE
      RAISE NOTICE 'Compte smoke % a % lignes — non supprimé', r.numero, n;
    END IF;
  END LOOP;
END $$;

-- 4) Supprimer tout résidu hors plan légal (0 ligne) ; sinon bloquer saisie
DO $$
DECLARE
  r RECORD;
  n INT;
  legal TEXT[] := ARRAY[
    '101000','401000','401100','408000','411000','421000','467000',
    '521000','531000','571000','601000','611000','641000','651000','701000','751000'
  ];
BEGIN
  FOR r IN SELECT id, numero FROM comptes WHERE numero <> ALL (legal)
  LOOP
    SELECT count(*) INTO n FROM lignes_ecriture WHERE compte_id = r.id;
    IF n = 0 THEN
      UPDATE tiers SET compte_id = NULL WHERE compte_id = r.id;
      UPDATE comptes_bancaires SET compte_id = NULL WHERE compte_id = r.id;
      DELETE FROM comptes WHERE id = r.id;
    ELSE
      UPDATE comptes SET
        autorise_saisie = FALSE,
        actif = FALSE,
        modifie_le = NOW()
      WHERE id = r.id;
      RAISE NOTICE 'Hors-plan % conserve (désactivé) : % lignes à reprendre manuellement', r.numero, n;
    END IF;
  END LOOP;
END $$;

-- 5) Marquer profil
UPDATE organisation_profil SET
  referentiel = 'SYCEBNL',
  notes = 'Plan légal OHADA SYCEBNL SMT v1.0.0-legal — héritages convertis 13 déc 2026.',
  modifie_le = NOW();
