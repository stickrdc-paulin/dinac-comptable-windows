-- Paramètres RH : comptes comptables (trésorerie salaires, charge, salaires à payer).
-- valeur_texte porte l’UUID du compte ; pas de hardcode de numéro.

ALTER TABLE rh_parametres
  ADD COLUMN IF NOT EXISTS valeur_texte TEXT;

INSERT INTO rh_parametres (cle, libelle, valeur_num, valeur_texte, devise, notes)
VALUES
  (
    'compte_tresorerie_salaires',
    'Compte trésorerie salaires',
    NULL,
    NULL,
    'CDF',
    'Compte de trésorerie (classe 5) destinée au paiement des salaires. Contrôle des fonds avant ordre masse.'
  ),
  (
    'compte_charge_salaires',
    'Compte de charge salaires',
    NULL,
    NULL,
    'CDF',
    'Compte de charge (ex. 641) proposé par défaut à la comptabilisation.'
  ),
  (
    'compte_salaires_a_payer',
    'Compte salaires à payer',
    NULL,
    NULL,
    'CDF',
    'Compte de règlement / salaires à payer (ex. 421) proposé par défaut à la comptabilisation.'
  )
ON CONFLICT (cle) DO NOTHING;
