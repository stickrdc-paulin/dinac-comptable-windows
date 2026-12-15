-- SMIG (salaire minimum) — paramètre RH éditable pour barème / contrôle.

CREATE TABLE IF NOT EXISTS rh_parametres (
  cle          TEXT PRIMARY KEY,
  libelle      TEXT NOT NULL,
  valeur_num   NUMERIC(18,2),
  devise       TEXT NOT NULL DEFAULT 'CDF',
  notes        TEXT,
  modifie_le   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO rh_parametres (cle, libelle, valeur_num, devise, notes)
VALUES
  (
    'smig_mois',
    'SMIG mensuel',
    NULL,
    'CDF',
    'Salaire minimum interprofessionnel garanti (mensuel). Éditable — sert de référence pour le barème et le contrôle des fiches.'
  ),
  (
    'smig_jour',
    'SMIG journalier',
    NULL,
    'CDF',
    'SMIG par jour ouvrable (optionnel). Si vide, dérivé du mensuel ÷ jours ouvrables (26).'
  )
ON CONFLICT (cle) DO NOTHING;
