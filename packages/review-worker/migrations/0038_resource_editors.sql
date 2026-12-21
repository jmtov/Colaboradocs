-- Quién puede editar, sin depender del tipo: documentos y presentaciones comparten la tabla y la regla.
-- `document_editors` queda sin uso (no se borra aquí: el código anterior sigue funcionando sobre esta base).
CREATE TABLE resource_editors (
  resource_type TEXT NOT NULL CHECK (resource_type IN ('document', 'deck')),
  resource_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('person', 'label')),
  ref_id TEXT NOT NULL,
  PRIMARY KEY (resource_type, resource_id, kind, ref_id)
);
CREATE INDEX resource_editors_ref ON resource_editors (kind, ref_id);

INSERT INTO resource_editors (resource_type, resource_id, kind, ref_id)
SELECT 'document', document_id, kind, ref_id FROM document_editors;

-- El historial acepta presentaciones. SQLite no deja cambiar un CHECK: se rehace la tabla, conservando el
-- `rowid` (desempata el orden de las filas con la misma fecha).
CREATE TABLE audit_events_new (
  id TEXT PRIMARY KEY,
  entity_kind TEXT NOT NULL CHECK (entity_kind IN ('task', 'document', 'deck')),
  entity_id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES reviewers(id),
  at TEXT NOT NULL,
  field TEXT NOT NULL,
  from_value TEXT,
  to_value TEXT
);
INSERT INTO audit_events_new (rowid, id, entity_kind, entity_id, actor_id, at, field, from_value, to_value)
SELECT rowid, id, entity_kind, entity_id, actor_id, at, field, from_value, to_value FROM audit_events;
DROP TABLE audit_events;
ALTER TABLE audit_events_new RENAME TO audit_events;
CREATE INDEX audit_events_entity ON audit_events (entity_kind, entity_id, at);
