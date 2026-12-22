-- Enlaces para ver un recurso sin PIN (hoy, presentaciones). El token se guarda solo como hash: una copia de
-- la base no da acceso a nada. `resource_kind` lo valida el código (cada tipo registra qué muestra y qué oculta).
CREATE TABLE share_links (
  id TEXT PRIMARY KEY,
  resource_kind TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES reviewers(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  revoked_by TEXT REFERENCES reviewers(id)
);
CREATE INDEX share_links_resource ON share_links (resource_kind, resource_id);
