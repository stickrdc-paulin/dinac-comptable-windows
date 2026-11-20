-- Types tiers : Agent + Prestataire de services
ALTER TABLE tiers DROP CONSTRAINT IF EXISTS tiers_type_tiers_check;
ALTER TABLE tiers ADD CONSTRAINT tiers_type_tiers_check
  CHECK (type_tiers IN ('fournisseur','client','autre','agent','prestataire'));
