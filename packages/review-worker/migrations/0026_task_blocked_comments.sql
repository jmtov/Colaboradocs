-- Tarea bloqueada y comentarios en la tarea. Aditiva: columnas y tablas nuevas, nada de lo que ya había cambia.
-- `blocked_reason`: por qué está frenada la tarea (texto corto); NULL = no está bloqueada.
ALTER TABLE tasks ADD COLUMN blocked_reason TEXT;

-- Comentarios de una tarea, en orden de llegada. Sin borrado en cascada: borrar la tarea los borra desde el Worker.
CREATE TABLE task_comments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES reviewers(id),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX task_comments_task ON task_comments (task_id, created_at);
