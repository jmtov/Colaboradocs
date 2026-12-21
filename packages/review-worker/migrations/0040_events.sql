-- Eventos y asistencia. Los asistentes no son personas con PIN: van aparte y se reutilizan entre eventos.
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  date TEXT NOT NULL,
  place TEXT NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT REFERENCES reviewers(id)
);
CREATE INDEX events_date ON events (date);

-- El teléfono no es único: hay familias que comparten número.
CREATE TABLE attendees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  municipality TEXT NOT NULL,
  -- Cuándo autorizó el tratamiento de sus datos y quién lo registró.
  consent_at TEXT NOT NULL,
  consent_by TEXT REFERENCES reviewers(id)
);
CREATE INDEX attendees_phone ON attendees (phone);

CREATE TABLE event_guests (
  event_id TEXT NOT NULL REFERENCES events(id),
  attendee_id TEXT NOT NULL REFERENCES attendees(id),
  invited_at TEXT NOT NULL,
  attended_at TEXT,
  attended_by TEXT REFERENCES reviewers(id),
  PRIMARY KEY (event_id, attendee_id)
);
CREATE INDEX event_guests_attendee ON event_guests (attendee_id);

-- Editores y el historial aceptan eventos. SQLite no deja cambiar un CHECK: se rehacen las tablas
-- (el `rowid` del historial se conserva, desempata filas con la misma fecha).
CREATE TABLE resource_editors_new (
  resource_type TEXT NOT NULL CHECK (resource_type IN ('document', 'deck', 'event')),
  resource_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('person', 'label')),
  ref_id TEXT NOT NULL,
  PRIMARY KEY (resource_type, resource_id, kind, ref_id)
);
INSERT INTO resource_editors_new SELECT resource_type, resource_id, kind, ref_id FROM resource_editors;
DROP TABLE resource_editors;
ALTER TABLE resource_editors_new RENAME TO resource_editors;
CREATE INDEX resource_editors_ref ON resource_editors (kind, ref_id);

CREATE TABLE audit_events_new (
  id TEXT PRIMARY KEY,
  entity_kind TEXT NOT NULL CHECK (entity_kind IN ('task', 'document', 'deck', 'event')),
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
