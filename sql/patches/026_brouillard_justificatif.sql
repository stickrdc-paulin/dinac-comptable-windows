-- Brouillard : pièce jointe et origine extourne.
-- Idempotent. N’écrit aucune pièce dans les livres.

ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS piece_jointe_nom TEXT;
ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS piece_jointe_chemin TEXT;
ALTER TABLE brouillard_ecritures DROP CONSTRAINT IF EXISTS brouillard_ecritures_origine_check;
ALTER TABLE brouillard_ecritures
  ADD CONSTRAINT brouillard_ecritures_origine_check
  CHECK (origine IN ('manuel', 'modele', 'abonnement', 'lot', 'releve', 'extourne'));
