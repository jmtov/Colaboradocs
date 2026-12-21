-- Dirección legible para la inscripción. La de los eventos que ya existen se pone al guardarlos o al
-- abrir su inscripción.
ALTER TABLE events ADD COLUMN slug TEXT;
CREATE UNIQUE INDEX events_slug ON events (slug);
