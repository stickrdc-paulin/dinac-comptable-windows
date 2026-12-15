-- Barème salarial : classification / échelon → taux (jour / mois).
-- La fiche agent peut lier un échelon ; le salaire de base reste éditable manuellement.

CREATE TABLE IF NOT EXISTS rh_bareme (
  id                 UUID PRIMARY KEY DEFAULT dinac_uuid(),
  classification     TEXT NOT NULL,
  echelon            TEXT NOT NULL,
  libelle            TEXT,
  salaire_base_jour  NUMERIC(18,2),
  salaire_base_mois  NUMERIC(18,2),
  actif              BOOLEAN NOT NULL DEFAULT TRUE,
  cree_le            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (classification, echelon)
);

ALTER TABLE rh_agents
  ADD COLUMN IF NOT EXISTS bareme_id UUID REFERENCES rh_bareme(id);

CREATE INDEX IF NOT EXISTS idx_rh_agents_bareme ON rh_agents(bareme_id);

INSERT INTO rh_bareme (classification, echelon, libelle, salaire_base_jour, salaire_base_mois)
VALUES
  ('A', '1', 'Cadre A1', 45000, 1170000),
  ('A', '2', 'Cadre A2', 52000, 1352000),
  ('B', '1', 'Agent B1', 28000, 728000),
  ('B', '2', 'Agent B2', 32000, 832000),
  ('C', '1', 'Support C1', 18000, 468000)
ON CONFLICT (classification, echelon) DO NOTHING;
