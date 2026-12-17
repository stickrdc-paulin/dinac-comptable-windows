-- SMIG horaire + rappel plancher SMIG × 1
INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes)
VALUES (
  'smig_heure',
  'SMIG horaire',
  NULL,
  'CDF',
  'SMIG par heure (optionnel). Si vide, dérivé du journalier ÷ 8 heures ouvrables.'
)
ON CONFLICT (cle) DO NOTHING;
