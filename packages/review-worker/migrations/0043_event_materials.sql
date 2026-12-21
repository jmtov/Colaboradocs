-- Documentos y presentaciones asociados a un evento. `item_id` apunta a una de dos tablas, según
-- `kind`; lo archivado se sigue guardando y simplemente no se muestra.
CREATE TABLE event_materials (
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('document', 'deck')),
  item_id TEXT NOT NULL,
  added_at TEXT NOT NULL,
  added_by TEXT NOT NULL REFERENCES reviewers(id),
  PRIMARY KEY (event_id, kind, item_id)
);
