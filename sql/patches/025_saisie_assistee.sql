-- Saisie assistée : modèles, abonnements, brouillard.
-- Idempotent. N’écrit aucune pièce dans les livres.

CREATE TABLE IF NOT EXISTS modeles_ecriture (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  code            TEXT NOT NULL UNIQUE,
  libelle         TEXT NOT NULL,
  journal_code    TEXT NOT NULL,
  lignes          JSONB NOT NULL,
  axe_projet_id   UUID REFERENCES axes_analytiques(id),
  axe_fonds_id    UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id UUID REFERENCES axes_analytiques(id),
  motif_absence   TEXT,
  cree_par        UUID REFERENCES utilisateurs(id),
  cree_le         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS abonnements_ecriture (
  id               UUID PRIMARY KEY DEFAULT dinac_uuid(),
  libelle          TEXT NOT NULL,
  journal_code     TEXT NOT NULL,
  periodicite      TEXT NOT NULL CHECK (periodicite IN ('mensuel', 'trimestriel', 'annuel')),
  date_prochaine   DATE NOT NULL,
  date_fin         DATE,
  lignes           JSONB NOT NULL,
  axe_projet_id    UUID REFERENCES axes_analytiques(id),
  axe_fonds_id     UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id  UUID REFERENCES axes_analytiques(id),
  motif_absence    TEXT,
  actif            BOOLEAN NOT NULL DEFAULT TRUE,
  cree_par         UUID REFERENCES utilisateurs(id),
  cree_le          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brouillard_ecritures (
  id               UUID PRIMARY KEY DEFAULT dinac_uuid(),
  origine          TEXT NOT NULL CHECK (origine IN ('manuel', 'modele', 'abonnement', 'lot', 'releve')),
  origine_id       UUID,
  journal_code     TEXT NOT NULL,
  date_ecriture    DATE NOT NULL,
  piece            TEXT,
  libelle          TEXT NOT NULL,
  lignes           JSONB NOT NULL,
  axe_projet_id    UUID REFERENCES axes_analytiques(id),
  axe_fonds_id     UUID REFERENCES axes_analytiques(id),
  axe_bailleur_id  UUID REFERENCES axes_analytiques(id),
  motif_absence    TEXT,
  statut           TEXT NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'en_cours', 'valide', 'abandonne')),
  ecriture_id      UUID REFERENCES ecritures(id),
  releve_id        UUID REFERENCES releves_bancaires(id),
  cree_par         UUID REFERENCES utilisateurs(id),
  cree_le          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brouillard_statut ON brouillard_ecritures(statut, date_ecriture);
DROP INDEX IF EXISTS idx_brouillard_releve_ouvert;
CREATE UNIQUE INDEX IF NOT EXISTS idx_brouillard_releve_ouvert
  ON brouillard_ecritures(releve_id)
  WHERE releve_id IS NOT NULL AND statut IN ('brouillon', 'en_cours');

ALTER TABLE brouillard_ecritures DROP CONSTRAINT IF EXISTS brouillard_ecritures_statut_check;
ALTER TABLE brouillard_ecritures
  ADD CONSTRAINT brouillard_ecritures_statut_check
  CHECK (statut IN ('brouillon', 'en_cours', 'valide', 'abandonne'));
