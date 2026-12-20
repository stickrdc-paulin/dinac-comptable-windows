-- Gestes de pièce conservés au brouillard : change et règlement.
-- Idempotent. N’écrit aucune pièce dans les livres.

ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS ecriture_change BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS ecriture_reglement BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE brouillard_ecritures ADD COLUMN IF NOT EXISTS reglement JSONB;
