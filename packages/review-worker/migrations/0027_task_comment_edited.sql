-- Cuándo se editó un comentario de tarea (NULL = nunca). Aditiva.
ALTER TABLE task_comments ADD COLUMN edited_at TEXT;
