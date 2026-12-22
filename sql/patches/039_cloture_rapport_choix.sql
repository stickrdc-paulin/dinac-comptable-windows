-- Rapport d’exécution et choix des fonds non utilisés à la clôture de projet.
-- N’écrit aucune pièce. N’invente aucun montant. Ne clôture aucun projet.

ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS rapport JSONB;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS choix_fonds TEXT;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS accord_bailleur TEXT;
ALTER TABLE projet_clotures
  ADD COLUMN IF NOT EXISTS projet_cible_id UUID REFERENCES axes_analytiques(id);

ALTER TABLE projet_clotures DROP CONSTRAINT IF EXISTS projet_clotures_choix_fonds_check;
ALTER TABLE projet_clotures
  ADD CONSTRAINT projet_clotures_choix_fonds_check
  CHECK (
    choix_fonds IS NULL
    OR choix_fonds IN ('retour_bailleur', 'fonds_propres', 'transfert_projet')
  );
