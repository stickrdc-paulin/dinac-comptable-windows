-- Droits de saisie par journal. Sans ligne, tous les journaux restent ouverts.
-- Idempotent. N’écrit aucune pièce.

CREATE TABLE IF NOT EXISTS utilisateur_journaux (
  utilisateur_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  journal_code   TEXT NOT NULL,
  PRIMARY KEY (utilisateur_id, journal_code)
);
