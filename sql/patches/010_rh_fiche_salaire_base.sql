-- RH : salaire de base manuel sur la fiche agent (évolutif, pas recalcul auto).
-- Pointage mensuel s'applique sur ce taux pour le bulletin.

ALTER TABLE rh_agents
  ADD COLUMN IF NOT EXISTS fonction TEXT,
  ADD COLUMN IF NOT EXISTS departement TEXT,
  ADD COLUMN IF NOT EXISTS salaire_base_jour NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS salaire_base_mois NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS indemnite_logement NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS indemnite_transport NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS jours_ouvrables_defaut SMALLINT NOT NULL DEFAULT 26;

ALTER TABLE rh_paiements
  ADD COLUMN IF NOT EXISTS jours_pointes NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS salaire_base_applique NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS brut NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS cotisations NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS ipr NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS net_a_payer NUMERIC(18,2);
