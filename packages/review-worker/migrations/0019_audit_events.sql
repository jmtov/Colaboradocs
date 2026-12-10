-- Historial de cambios (tareas y documentos): una fila por campo que cambia, más una al crear y otra al borrar.
-- Sin clave foránea hacia la entidad: el historial de algo borrado se conserva. Solo se escribe, nunca se edita.
-- `entity_kind` dice a qué tabla se refiere `entity_id` ('task', 'document'). `from_value` y `to_value` son texto;
-- las etiquetas, una lista JSON de ids ordenada.
CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  entity_kind TEXT NOT NULL CHECK (entity_kind IN ('task', 'document')),
  entity_id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES reviewers(id),
  at TEXT NOT NULL,
  field TEXT NOT NULL,
  from_value TEXT,
  to_value TEXT
);
CREATE INDEX audit_events_entity ON audit_events (entity_kind, entity_id, at);
