-- Paie RDC 0.1.106 : taux, bulletins figés, clôture du mois, ordre, historique.

-- Les taux (0,5 % ONEM) exigent plus de deux décimales. Le SMIG reste en montants.
ALTER TABLE rh_parametres
  ALTER COLUMN valeur_num TYPE NUMERIC(18,6);

ALTER TABLE rh_agents
  ADD COLUMN IF NOT EXISTS devise TEXT NOT NULL DEFAULT 'CDF';

ALTER TABLE rh_paiements DROP CONSTRAINT IF EXISTS rh_paiements_type_element_check;
ALTER TABLE rh_paiements
  ADD CONSTRAINT rh_paiements_type_element_check
  CHECK (type_element IN ('salaire', 'prime', 'autre', 'acompte', 'rappel'));

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'rh_paiements'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%montant%'
  LOOP
    EXECUTE format('ALTER TABLE rh_paiements DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;
ALTER TABLE rh_paiements
  ADD CONSTRAINT rh_paiements_montant_check CHECK (montant >= 0);

ALTER TABLE rh_paiements
  ADD COLUMN IF NOT EXISTS bulletin_id UUID,
  ADD COLUMN IF NOT EXISTS devise TEXT NOT NULL DEFAULT 'CDF';

CREATE TABLE IF NOT EXISTS rh_bulletins (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  agent_id        UUID NOT NULL REFERENCES rh_agents(id) ON DELETE RESTRICT,
  periode         TEXT NOT NULL,
  statut          TEXT NOT NULL DEFAULT 'prepare'
                    CHECK (statut IN ('prepare', 'valide', 'paye', 'annule')),
  jours_pointes   NUMERIC(8,2) NOT NULL DEFAULT 26,
  devise          TEXT NOT NULL DEFAULT 'CDF',
  brut            NUMERIC(18,2) NOT NULL DEFAULT 0,
  assiette        NUMERIC(18,2) NOT NULL DEFAULT 0,
  cnss_salarie    NUMERIC(18,2) NOT NULL DEFAULT 0,
  cnss_employeur  NUMERIC(18,2) NOT NULL DEFAULT 0,
  inpp            NUMERIC(18,2) NOT NULL DEFAULT 0,
  onem            NUMERIC(18,2) NOT NULL DEFAULT 0,
  irpp            NUMERIC(18,2) NOT NULL DEFAULT 0,
  acomptes        NUMERIC(18,2) NOT NULL DEFAULT 0,
  net_a_payer     NUMERIC(18,2) NOT NULL DEFAULT 0,
  snapshot        JSONB NOT NULL DEFAULT '{}'::jsonb,
  paiement_id     UUID REFERENCES rh_paiements(id),
  valide_le       TIMESTAMPTZ,
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (agent_id, periode)
);

CREATE INDEX IF NOT EXISTS idx_rh_bulletins_periode ON rh_bulletins(periode);

CREATE TABLE IF NOT EXISTS rh_periodes_paie (
  periode       TEXT PRIMARY KEY,
  statut        TEXT NOT NULL DEFAULT 'ouverte'
                  CHECK (statut IN ('ouverte', 'close')),
  cloture_le    TIMESTAMPTZ,
  cloture_par   UUID REFERENCES utilisateurs(id),
  notes         TEXT
);

CREATE TABLE IF NOT EXISTS rh_historique_bases (
  id                   UUID PRIMARY KEY DEFAULT dinac_uuid(),
  agent_id             UUID NOT NULL REFERENCES rh_agents(id) ON DELETE CASCADE,
  salaire_base_jour    NUMERIC(18,2),
  salaire_base_mois    NUMERIC(18,2),
  indemnite_logement   NUMERIC(18,2),
  indemnite_transport  NUMERIC(18,2),
  bareme_id            UUID,
  devise               TEXT,
  motif                TEXT,
  utilisateur_id       UUID REFERENCES utilisateurs(id),
  cree_le              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rh_hist_bases_agent ON rh_historique_bases(agent_id, cree_le DESC);

CREATE TABLE IF NOT EXISTS rh_ordres_paiement (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  periode         TEXT NOT NULL,
  total_usd       NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_cdf       NUMERIC(18,2) NOT NULL DEFAULT 0,
  statut          TEXT NOT NULL DEFAULT 'prepare'
                    CHECK (statut IN ('prepare', 'envoye', 'lie')),
  lignes          JSONB NOT NULL DEFAULT '[]'::jsonb,
  cree_par        UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes)
VALUES
  ('cnss_salarie', 'CNSS salarié', 0.05, 'CDF', 'Décret 18/041 : 5 % pensions, à charge du travailleur.'),
  ('cnss_employeur', 'CNSS employeur', 0.13, 'CDF', 'Décret 18/041 : 5 % pensions + 6,5 % familles + 1,5 % risques.'),
  ('inpp', 'INPP employeur', 0.02, 'CDF', 'Taux paramétrable. Arrêté 2006 encore listé ; arrêté 2025 non lu en entier.'),
  ('onem', 'ONEM employeur', 0.005, 'CDF', 'Arrêté 028/2025 : 0,5 % de la rémunération mensuelle.'),
  ('assiette_hors_indemnites', 'Assiette hors logement et transport', 1, 'CDF', '1 = oui (Code du travail art. 7, litera h). 0 = brut entier.'),
  ('irpp_plafond_pct', 'Plafond IRPP', 0.30, 'CDF', 'DGI : l’impôt ne peut dépasser 30 % de la base.')
ON CONFLICT (cle) DO NOTHING;

-- Si un essai antérieur a arrondi 0,5 % en 0,01, rétablir le taux de l’arrêté.
UPDATE rh_parametres
SET valeur_num = 0.005, modifie_le = NOW()
WHERE cle = 'onem'
  AND valeur_num = 0.01
  AND notes ILIKE '%0,5 %';
