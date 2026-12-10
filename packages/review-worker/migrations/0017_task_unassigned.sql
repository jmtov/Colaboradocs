-- Tareas sin asignado: `assignee_id` pasa a aceptar NULL («nadie»; pendiente de que alguien la tome).
-- SQLite no quita un NOT NULL con ALTER: se reconstruye la tabla con las mismas columnas y se copian las filas.
-- Nada tiene clave foránea hacia `tasks` (las etiquetas de `item_labels` van por id, sin ella).
CREATE TABLE tasks_new (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  document_id TEXT,
  block_id TEXT,
  assignee_id TEXT REFERENCES reviewers(id),
  -- AAAA-MM-DD: un día, sin hora ni zona.
  due_date TEXT NOT NULL,
  done_at TEXT,
  created_by TEXT NOT NULL REFERENCES reviewers(id),
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
  label_id TEXT REFERENCES task_labels(id),
  description TEXT
);
INSERT INTO tasks_new (id, title, document_id, block_id, assignee_id, due_date, done_at, created_by, created_at, status, label_id, description)
  SELECT id, title, document_id, block_id, assignee_id, due_date, done_at, created_by, created_at, status, label_id, description FROM tasks;
DROP TABLE tasks;
ALTER TABLE tasks_new RENAME TO tasks;
CREATE INDEX tasks_assignee ON tasks (assignee_id, done_at, due_date);
CREATE INDEX tasks_document ON tasks (document_id, done_at, due_date);
CREATE INDEX tasks_label ON tasks (label_id, status, due_date);
