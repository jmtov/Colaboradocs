-- Presentaciones con control de revisión: dos personas no se pisan. El contador sube al guardar o descartar
-- el borrador y al publicar, así que quien abrió algo viejo choca en vez de pisar.
ALTER TABLE decks ADD COLUMN draft_revision INTEGER NOT NULL DEFAULT 0;
