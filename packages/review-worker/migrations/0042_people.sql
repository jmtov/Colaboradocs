-- Las personas de los eventos van aparte de los accesos (`reviewers`), que se pueden enlazar.
-- Nombre y contacto se guardan cifrados con `DATA_KEY`, que no está en la base: un respaldo no los revela.
-- `attendees` (0040) nunca llegó a una instancia remota; no se migran sus filas.
DROP TABLE event_guests;
DROP TABLE attendees;

CREATE TABLE people (
  id TEXT PRIMARY KEY,
  name_enc TEXT NOT NULL,
  -- La persona del equipo, si lo es.
  reviewer_id TEXT UNIQUE REFERENCES reviewers(id),
  created_at TEXT NOT NULL
);

CREATE TABLE person_contacts (
  person_id TEXT PRIMARY KEY REFERENCES people(id),
  -- Teléfono, barrio o vereda y municipio, cifrados juntos.
  data_enc TEXT NOT NULL,
  -- HMAC del teléfono: para encontrar repetidos sin descifrar. No es único (teléfonos compartidos).
  phone_hash TEXT NOT NULL
);
CREATE INDEX person_contacts_phone ON person_contacts (phone_hash);

CREATE TABLE person_consents (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(id),
  granted_at TEXT NOT NULL,
  recorded_by TEXT REFERENCES reviewers(id),
  revoked_at TEXT
);
CREATE INDEX person_consents_person ON person_consents (person_id);

CREATE TABLE event_guests (
  event_id TEXT NOT NULL REFERENCES events(id),
  person_id TEXT NOT NULL REFERENCES people(id),
  invited_at TEXT NOT NULL,
  attended_at TEXT,
  attended_by TEXT REFERENCES reviewers(id),
  PRIMARY KEY (event_id, person_id)
);
CREATE INDEX event_guests_person ON event_guests (person_id);
