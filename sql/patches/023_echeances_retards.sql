-- Échéances, rappels, intérêts et pénalités (comptes du plan uniquement).
CREATE TABLE IF NOT EXISTS echeances (
  id                          UUID PRIMARY KEY DEFAULT dinac_uuid(),
  type_echeance               TEXT NOT NULL
                                CHECK (type_echeance IN ('emprunt','pret','abonnement','salaire','fournisseur')),
  libelle                     TEXT NOT NULL,
  devise                      TEXT NOT NULL DEFAULT 'CDF'
                                CHECK (devise IN ('CDF','USD')),
  montant_principal           NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_principal >= 0),
  avec_interet                BOOLEAN NOT NULL DEFAULT FALSE,
  montant_interet             NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_interet >= 0),
  montant_penalite            NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (montant_penalite >= 0),
  compte_principal_id         UUID REFERENCES comptes(id),
  compte_charge_id            UUID REFERENCES comptes(id),
  compte_dette_id             UUID REFERENCES comptes(id),
  compte_charge_interet_id    UUID REFERENCES comptes(id),
  compte_charge_penalite_id   UUID REFERENCES comptes(id),
  compte_dette_accessoire_id  UUID REFERENCES comptes(id),
  date_echeance               DATE NOT NULL,
  date_rappel                 DATE,
  budget_ligne_id             UUID REFERENCES budget_lignes(id),
  rh_paiement_id              UUID REFERENCES rh_paiements(id),
  axe_projet_id               UUID REFERENCES axes_analytiques(id),
  ecriture_constatation_id    UUID REFERENCES ecritures(id),
  regle                       BOOLEAN NOT NULL DEFAULT FALSE,
  notes                       TEXT,
  cree_par                    UUID REFERENCES utilisateurs(id),
  cree_le                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modifie_le                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_echeances_date ON echeances(date_echeance);
