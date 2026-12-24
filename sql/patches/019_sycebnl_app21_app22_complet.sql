-- App. 22 : engagement manuel (commandes / bons de commande) en complément des dettes 401/481
ALTER TABLE budget_lignes
  ADD COLUMN IF NOT EXISTS montant_engagement NUMERIC(18,2) NOT NULL DEFAULT 0
    CHECK (montant_engagement >= 0);

COMMENT ON COLUMN budget_lignes.montant_engagement IS
  'App. 22 (d) Engagement complémentaire (commandes) en sus du solde créditeur 401/481/42…';

-- Comptes App. 8 clôture / fournisseurs investissement (si absents)
INSERT INTO comptes (
  numero, libelle, classe, type_compte, sens_solde,
  referentiel, autorise_saisie, compte_systeme, actif
)
SELECT v.numero, v.libelle,
       CASE WHEN v.numero = '166000' THEN 1 ELSE 4 END,
       'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE
FROM (VALUES
  ('481000', 'Fournisseurs d’investissements'),
  ('481200', 'Fournisseurs d’investissements — immobilisations corporelles'),
  ('166000', 'Emprunts et dettes assimilées')
) AS v(numero, libelle)
WHERE NOT EXISTS (SELECT 1 FROM comptes c WHERE c.numero = v.numero);
UPDATE comptes SET
  actif = TRUE,
  autorise_saisie = TRUE,
  referentiel = 'SYCEBNL',
  modifie_le = NOW()
WHERE numero IN ('481000', '481200', '166000');
