-- Inscripción pública a un evento. Lo que llega sin sesión espera aquí (cifrado, como las personas)
-- hasta que alguien del equipo lo apruebe; rechazarlo o que pase el evento lo borra.
ALTER TABLE events ADD COLUMN signup_open INTEGER NOT NULL DEFAULT 0;
-- Sube al anular el enlace personal de una persona: los enlaces anteriores dejan de servir.
ALTER TABLE event_guests ADD COLUMN link_version INTEGER NOT NULL DEFAULT 1;

CREATE TABLE event_signups (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  data_enc TEXT NOT NULL,
  phone_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX event_signups_event ON event_signups (event_id);

-- Envíos por conexión, para limitarlos (como `login_failures`).
CREATE TABLE signup_attempts (
  ip TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX signup_attempts_ip ON signup_attempts (ip, created_at);
