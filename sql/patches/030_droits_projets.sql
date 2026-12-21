-- Projets affectés à un compte. Le Lecteur ne lit que ces projets.
-- Sans ligne, le Lecteur ne voit aucun projet. Les autres rôles restent sans limite.
-- Idempotent. N’écrit aucune pièce.

CREATE TABLE IF NOT EXISTS utilisateur_projets (
  utilisateur_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  axe_projet_id  UUID NOT NULL REFERENCES axes_analytiques(id) ON DELETE CASCADE,
  PRIMARY KEY (utilisateur_id, axe_projet_id)
);
