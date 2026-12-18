-- Alignement officiel SYCEBNL (App. 8 / 21 / 22) — comptes projet 162 / 462 / 702
-- Idempotent. Préserve axes et écritures existantes (reclass via OD séparé).

INSERT INTO comptes (
  numero, libelle, classe, type_compte, sens_solde,
  referentiel, autorise_saisie, compte_systeme, actif
) VALUES
  ('162000', 'Fonds affectés aux investissements', 1, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('165000', 'Fonds non consommés en fin d’exercice', 1, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('163000', 'Fonds de contrepartie État', 1, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('164000', 'Autres fonds reçus', 1, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('462000', 'Fonds d’administration', 4, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('463000', 'Fonds de contrepartie État — administration', 4, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('464000', 'Autres fonds — administration', 4, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('702000', 'Quote-part de fonds d’administration transférés', 7, 'produit', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('707000', 'Produits accessoires / autres ressources', 7, 'produit', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE)
ON CONFLICT (numero) DO UPDATE SET
  actif = TRUE,
  autorise_saisie = TRUE,
  referentiel = 'SYCEBNL',
  compte_systeme = TRUE,
  classe = EXCLUDED.classe,
  type_compte = EXCLUDED.type_compte,
  sens_solde = EXCLUDED.sens_solde,
  modifie_le = NOW();

-- Libellé legacy 701 / 751 (conservés pour historique / migration)
UPDATE comptes
SET libelle = 'Subventions (legacy Stick — migrer vers 162/462)',
    modifie_le = NOW()
WHERE numero = '701000'
  AND libelle NOT ILIKE '%legacy%';

UPDATE comptes
SET libelle = 'Autres ressources (legacy Stick — préférer 707000)',
    modifie_le = NOW()
WHERE numero = '751000'
  AND libelle NOT ILIKE '%legacy%';

-- Budget : basculer préfixes seed 701/751 → 462/707 (codes SUB/RES conservés)
UPDATE budget_lignes
SET compte_prefixe = '462',
    libelle = 'Fonds d’administration (462)',
    modifie_le = NOW()
WHERE compte_prefixe LIKE '701%';

UPDATE budget_lignes
SET compte_prefixe = '707',
    libelle = 'Autres ressources / produits accessoires (707)',
    modifie_le = NOW()
WHERE compte_prefixe LIKE '751%';
