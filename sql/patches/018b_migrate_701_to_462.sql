-- Canal unique 0.1.12 : ce patch ne poste plus d’écriture.
-- Le reclassement historique 701/751 → 462 (pièces MIG-SYCEBNL-*) est déjà en base.
-- Toute pièce nouvelle se saisit dans le journal (Saisie d’écritures).
-- npm run db:migrate peut relire ce fichier : il ne fait qu’un NOTICE.

DO $$
BEGIN
  RAISE NOTICE '018b désactivé : journal unique — aucune écriture créée';
END $$;
