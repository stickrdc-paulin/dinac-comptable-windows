-- Module bonus RH : agents / fonctionnaires + préparation & suivi des paiements
-- Pas de 6ᵉ login — droits métier admin / validateur.

CREATE TABLE IF NOT EXISTS rh_agents (
  id            UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code          TEXT NOT NULL UNIQUE,
  nom           TEXT NOT NULL,
  type_agent    TEXT NOT NULL DEFAULT 'agent'
                  CHECK (type_agent IN ('agent', 'fonctionnaire')),
  matricule     TEXT,
  telephone     TEXT,
  actif         BOOLEAN NOT NULL DEFAULT TRUE,
  cree_le       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rh_paiements (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  agent_id        UUID NOT NULL REFERENCES rh_agents(id) ON DELETE RESTRICT,
  periode         TEXT NOT NULL,
  type_element    TEXT NOT NULL DEFAULT 'salaire'
                    CHECK (type_element IN ('salaire', 'prime', 'autre')),
  libelle         TEXT NOT NULL,
  montant         NUMERIC(18,2) NOT NULL CHECK (montant > 0),
  statut          TEXT NOT NULL DEFAULT 'prepare'
                    CHECK (statut IN ('prepare', 'valide', 'paye', 'annule')),
  date_prevue     DATE,
  date_paiement   DATE,
  notes           TEXT,
  ecriture_id     UUID REFERENCES ecritures(id),
  cree_par        UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rh_paiements_agent ON rh_paiements(agent_id);
CREATE INDEX IF NOT EXISTS idx_rh_paiements_periode ON rh_paiements(periode);
CREATE INDEX IF NOT EXISTS idx_rh_paiements_statut ON rh_paiements(statut);
