-- Bailleurs rattachés aux projets. Aucune pièce n’est créée.
-- Aucun fonds n’est inventé : seuls les axes et les liens sont posés.

INSERT INTO axes_analytiques (code, libelle, type_axe)
SELECT 'BAIL-DINAC', 'DINAC', 'bailleur'
WHERE NOT EXISTS (
  SELECT 1 FROM axes_analytiques WHERE code = 'BAIL-DINAC'
);

CREATE TABLE IF NOT EXISTS projet_bailleurs (
  axe_projet_id   UUID NOT NULL REFERENCES axes_analytiques(id) ON DELETE CASCADE,
  axe_bailleur_id UUID NOT NULL REFERENCES axes_analytiques(id) ON DELETE CASCADE,
  PRIMARY KEY (axe_projet_id, axe_bailleur_id)
);

-- Bailleurs déjà portés par les écritures du projet.
INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
SELECT DISTINCT l.axe_projet_id, l.axe_bailleur_id
FROM lignes_ecriture l
JOIN axes_analytiques p ON p.id = l.axe_projet_id AND p.type_axe = 'projet'
JOIN axes_analytiques b ON b.id = l.axe_bailleur_id AND b.type_axe = 'bailleur'
WHERE l.axe_projet_id IS NOT NULL
  AND l.axe_bailleur_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- PRJ-DN03 sans bailleur : DINAC, fonds propres, sans créer de fonds.
INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
SELECT p.id, b.id
FROM axes_analytiques p
JOIN axes_analytiques b ON b.code = 'BAIL-DINAC' AND b.type_axe = 'bailleur'
WHERE p.code = 'PRJ-DN03' AND p.type_axe = 'projet'
  AND NOT EXISTS (
    SELECT 1 FROM projet_bailleurs pb WHERE pb.axe_projet_id = p.id
  )
ON CONFLICT DO NOTHING;

-- Projets encore sans bailleur : bailleur déjà en base, sinon DINAC.
INSERT INTO projet_bailleurs (axe_projet_id, axe_bailleur_id)
SELECT p.id, b.id
FROM axes_analytiques p
JOIN axes_analytiques b ON b.type_axe = 'bailleur'
  AND b.code = CASE
    WHEN EXISTS (
      SELECT 1 FROM axes_analytiques x
      WHERE x.code = 'BAIL-UNESCO' AND x.type_axe = 'bailleur'
    ) THEN 'BAIL-UNESCO'
    ELSE 'BAIL-DINAC'
  END
WHERE p.type_axe = 'projet'
  AND NOT EXISTS (
    SELECT 1 FROM projet_bailleurs pb WHERE pb.axe_projet_id = p.id
  )
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS dinac_schema_marque (
  cle     TEXT PRIMARY KEY,
  fait_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO dinac_schema_marque (cle)
VALUES ('projet_bailleurs_init')
ON CONFLICT (cle) DO NOTHING;
