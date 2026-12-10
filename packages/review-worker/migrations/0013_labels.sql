-- Etiquetas para tareas, documentos y presentaciones: un solo catálogo (que crean y renombran los admins)
-- y varias etiquetas por elemento. Aditiva: no toca `task_labels` ni `tasks.label_id`, así que el código
-- anterior sigue funcionando sobre esta base mientras se despliega. Esas dos piezas se quitan en una
-- migración posterior, ya con el código nuevo en producción.
CREATE TABLE labels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- Sin distinguir mayúsculas (SQLite solo pliega ASCII: el resto lo comprueba el Worker).
CREATE UNIQUE INDEX labels_name ON labels (name COLLATE NOCASE);

-- Lo que ya había: las etiquetas de las tareas pasan al catálogo con los mismos ids.
INSERT INTO labels (id, name, created_at)
  SELECT id, name, created_at FROM task_labels;

-- Qué etiquetas lleva cada cosa. `item_id` es el id de la tarea, el documento o la presentación, según `kind`.
-- Vive aparte del contenido: volver a subir un documento o una presentación no pierde sus etiquetas.
-- Sin borrado en cascada: borrar una etiqueta suelta sus elementos desde el Worker.
CREATE TABLE item_labels (
  kind TEXT NOT NULL CHECK (kind IN ('task', 'document', 'deck')),
  item_id TEXT NOT NULL,
  label_id TEXT NOT NULL REFERENCES labels(id),
  PRIMARY KEY (kind, item_id, label_id)
);
CREATE INDEX item_labels_label ON item_labels (label_id, kind);

-- Lo que ya había: la etiqueta de cada tarea.
INSERT INTO item_labels (kind, item_id, label_id)
  SELECT 'task', id, label_id FROM tasks WHERE label_id IS NOT NULL;
