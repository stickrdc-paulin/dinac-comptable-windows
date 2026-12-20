-- Devise du relevé bancaire. Les lignes déjà importées restent sans devise :
-- le rapprochement automatique ne propose alors que si une seule devise est possible.
-- Idempotent. N’écrit aucune pièce.

ALTER TABLE releves_bancaires ADD COLUMN IF NOT EXISTS devise TEXT;
