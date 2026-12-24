-- Alignement officiel SYCEBNL (App. 8 / 21 / 22) — comptes projet 162 / 462 / 702
-- Idempotent. Préserve axes et écritures existantes (reclass via OD séparé).

INSERT INTO comptes (
  numero, libelle, classe, type_compte, sens_solde,
  referentiel, autorise_saisie, compte_systeme, actif
)
SELECT v.numero, v.libelle, v.classe, v.type_compte, v.sens_solde,
       'SYCEBNL', TRUE, TRUE, TRUE
FROM (VALUES
  ('162000', 'Fonds affectés aux investissements', 1, 'passif', 'crediteur'),
  ('165000', 'Fonds non consommés en fin d’exercice', 1, 'passif', 'crediteur'),
  ('163000', 'Fonds de contrepartie État', 1, 'passif', 'crediteur'),
  ('164000', 'Autres fonds reçus', 1, 'passif', 'crediteur'),
  ('462000', 'Fonds d’administration', 4, 'passif', 'crediteur'),
  ('463000', 'Fonds de contrepartie État — administration', 4, 'passif', 'crediteur'),
  ('464000', 'Autres fonds — administration', 4, 'passif', 'crediteur'),
  ('702000', 'Quote-part de fonds d’administration transférés', 7, 'produit', 'crediteur'),
  ('707000', 'Produits accessoires / autres ressources', 7, 'produit', 'crediteur')
) AS v(numero, libelle, classe, type_compte, sens_solde)
WHERE NOT EXISTS (SELECT 1 FROM comptes c WHERE c.numero = v.numero);
UPDATE comptes c SET
  actif = TRUE,
  autorise_saisie = TRUE,
  referentiel = 'SYCEBNL',
  compte_systeme = TRUE,
  classe = v.classe,
  type_compte = v.type_compte,
  sens_solde = v.sens_solde,
  modifie_le = NOW()
FROM (VALUES
  ('162000', 1, 'passif', 'crediteur'),
  ('165000', 1, 'passif', 'crediteur'),
  ('163000', 1, 'passif', 'crediteur'),
  ('164000', 1, 'passif', 'crediteur'),
  ('462000', 4, 'passif', 'crediteur'),
  ('463000', 4, 'passif', 'crediteur'),
  ('464000', 4, 'passif', 'crediteur'),
  ('702000', 7, 'produit', 'crediteur'),
  ('707000', 7, 'produit', 'crediteur')
) AS v(numero, classe, type_compte, sens_solde)
WHERE c.numero = v.numero;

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
