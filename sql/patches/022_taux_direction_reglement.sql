-- Taux direction (FC pour 1 USD) pour règlements croisés / mixtes, sans 776.
CREATE TABLE IF NOT EXISTS taux_direction (
  date_taux    DATE PRIMARY KEY,
  taux         NUMERIC(18,6) NOT NULL CHECK (taux > 0),
  source_info  TEXT,
  cree_le      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO taux_direction (date_taux, taux, source_info)
SELECT CURRENT_DATE, 2300, 'seed|direction'
WHERE NOT EXISTS (SELECT 1 FROM taux_direction);
