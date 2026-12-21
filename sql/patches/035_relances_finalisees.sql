-- Relances finalisées : le texte est conservé, rien n’est envoyé,
-- aucune pièce n’est écrite par cette table.

CREATE TABLE IF NOT EXISTS relances_finalisees (
  id               UUID PRIMARY KEY DEFAULT dinac_uuid(),
  origine          TEXT NOT NULL,
  origine_id       TEXT NOT NULL,
  tiers_id         UUID REFERENCES tiers(id),
  devise           TEXT NOT NULL CHECK (devise IN ('CDF', 'USD')),
  montant          NUMERIC(18,2) NOT NULL CHECK (montant > 0),
  date_relance     DATE NOT NULL,
  jours_retard     INTEGER NOT NULL DEFAULT 0 CHECK (jours_retard >= 0),
  texte            TEXT NOT NULL,
  axe_projet_id    UUID REFERENCES axes_analytiques(id),
  budget_ligne_id  UUID REFERENCES budget_lignes(id),
  cree_par         UUID REFERENCES utilisateurs(id),
  cree_le          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_relances_finalisees_origine
  ON relances_finalisees(origine, origine_id, devise);
