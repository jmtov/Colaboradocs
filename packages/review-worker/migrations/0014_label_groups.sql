-- Grupos de etiquetas: cada etiqueta está en a lo más un grupo (o en ninguno). Sirven para ordenar el
-- selector y los filtros por secciones y para filtrar por un grupo entero. Aditiva.
CREATE TABLE label_groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX label_groups_name ON label_groups (name COLLATE NOCASE);

-- Sin REFERENCES: SQLite no deja añadir una columna con clave foránea y valor por omisión no nulo, y
-- borrar un grupo suelta sus etiquetas desde el Worker (batch), como en `item_labels`.
ALTER TABLE labels ADD COLUMN group_id TEXT;
CREATE INDEX labels_group ON labels (group_id);
