-- Patch 014 — anti-déséquilibre bilan (test DINAC)
-- Cause : compte 531000 Caisse désactivé avec solde → exclu du bilan.
-- Méthode sûre : réactivation (historique conservé, pas d’annulation massive).

UPDATE comptes
SET actif = TRUE, modifie_le = NOW()
WHERE numero = '531000'
  AND actif = FALSE
  AND EXISTS (
    SELECT 1 FROM lignes_ecriture l WHERE l.compte_id = comptes.id
  );
