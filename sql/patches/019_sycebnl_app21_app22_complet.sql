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
) VALUES
  ('481000', 'Fournisseurs d’investissements', 4, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('481200', 'Fournisseurs d’investissements — immobilisations corporelles', 4, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE),
  ('166000', 'Emprunts et dettes assimilées', 1, 'passif', 'crediteur', 'SYCEBNL', TRUE, TRUE, TRUE)
ON CONFLICT (numero) DO UPDATE SET
  actif = TRUE,
  autorise_saisie = TRUE,
  referentiel = 'SYCEBNL',
  modifie_le = NOW();
