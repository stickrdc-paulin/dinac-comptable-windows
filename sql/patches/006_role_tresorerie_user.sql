-- Remplacer le doublon saisie2 par le compte Trésorerie (plafond 5).
UPDATE utilisateurs
SET
  login = 'tresorerie',
  nom_complet = 'Trésorerie / Banque',
  role = 'tresorerie',
  actif = TRUE,
  modifie_le = NOW()
WHERE login = 'saisie2'
  AND NOT EXISTS (SELECT 1 FROM utilisateurs WHERE login = 'tresorerie');

UPDATE utilisateurs
SET actif = FALSE, modifie_le = NOW()
WHERE login = 'saisie2'
  AND EXISTS (SELECT 1 FROM utilisateurs WHERE login = 'tresorerie');
