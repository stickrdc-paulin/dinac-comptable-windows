-- Sync desktop / offline — table d'idempotence des opérations client
CREATE TABLE IF NOT EXISTS sync_ops (
  id              UUID PRIMARY KEY DEFAULT dinac_uuid(),
  client_op_id    TEXT NOT NULL UNIQUE,
  utilisateur_id  UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  entite          TEXT NOT NULL,
  action          TEXT NOT NULL,
  entite_id       UUID,
  applique_le     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_ops_user ON sync_ops(utilisateur_id);
CREATE INDEX IF NOT EXISTS idx_comptes_modifie ON comptes(modifie_le);
