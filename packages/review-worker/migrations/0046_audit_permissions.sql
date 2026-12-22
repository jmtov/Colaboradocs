-- El historial acepta cambios de acceso: personas (`reviewer`), quién tiene qué rol en una etiqueta (`label`)
-- y los roles de etiqueta (`label_role`). SQLite no deja cambiar un CHECK: se rehace la tabla, conservando el
-- `rowid` (desempata el orden de las filas con la misma fecha).
CREATE TABLE audit_events_new (
  id TEXT PRIMARY KEY,
  entity_kind TEXT NOT NULL CHECK (entity_kind IN ('task', 'document', 'deck', 'event', 'reviewer', 'label', 'label_role')),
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
