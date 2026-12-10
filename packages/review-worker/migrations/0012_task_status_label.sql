-- Estado y etiqueta de las tareas. Retrocompatible: columnas con valor por omisión y `done_at`
-- sigue siendo la verdad de «hecha», así que el código anterior sigue funcionando sobre esta base.
--
-- Estado: `todo | doing | done`. Invariante: `status = 'done'` ⇔ `done_at` no es nulo.
ALTER TABLE tasks ADD COLUMN status TEXT NOT NULL DEFAULT 'todo'
  CHECK (status IN ('todo', 'doing', 'done'));
UPDATE tasks SET status = 'done' WHERE done_at IS NOT NULL;

-- Etiquetas: lista cerrada por instancia (las crean y renombran los admins). Una por tarea.
-- Es una fila con id, y no un texto, para que más adelante una etiqueta pueda ser un ámbito.
CREATE TABLE task_labels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- Sin distinguir mayúsculas (SQLite solo pliega ASCII: el resto lo comprueba el Worker).
CREATE UNIQUE INDEX task_labels_name ON task_labels (name COLLATE NOCASE);

-- Sin clave foránea con borrado: borrar una etiqueta suelta sus tareas desde el Worker.
ALTER TABLE tasks ADD COLUMN label_id TEXT REFERENCES task_labels(id);
CREATE INDEX tasks_label ON tasks (label_id, status, due_date);
