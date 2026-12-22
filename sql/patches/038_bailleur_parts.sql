-- Parts prévues des bailleurs d’un projet. Montants USD et CDF séparés.
-- Aucune écriture n’est créée. Aucune conversion.

CREATE TABLE IF NOT EXISTS projet_bailleur_parts (
  exercice_id     UUID NOT NULL REFERENCES exercices(id),
  axe_projet_id   UUID NOT NULL REFERENCES axes_analytiques(id),
  axe_bailleur_id UUID NOT NULL REFERENCES axes_analytiques(id),
  montant_usd     NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_usd >= 0),
  montant_cdf     NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_cdf >= 0),
  PRIMARY KEY (exercice_id, axe_projet_id, axe_bailleur_id)
);
