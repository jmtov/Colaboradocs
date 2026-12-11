-- Responsables por etiqueta: una descripción, un catálogo de roles de etiqueta (que crean los admins) y
-- quién tiene qué rol en cada etiqueta. Aditiva: el código anterior sigue funcionando sobre esta base.
ALTER TABLE labels ADD COLUMN description TEXT;

-- Los roles de etiqueta (responsable, apoyo…: los nombres los pone cada grupo).
CREATE TABLE label_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- Sin distinguir mayúsculas (SQLite solo pliega ASCII: el resto lo comprueba el Worker).
CREATE UNIQUE INDEX label_roles_name ON label_roles (name COLLATE NOCASE);

-- Qué permisos da un rol dentro de la etiqueta (`label:edit`, `label:assign`). El catálogo de permisos
-- válidos vive en el código (`review-core`); aquí solo se elige cuáles lleva cada rol.
-- Sin borrado en cascada: borrar un rol suelta sus permisos y asignaciones desde el Worker.
CREATE TABLE label_role_permissions (
  role_id TEXT NOT NULL REFERENCES label_roles(id),
  permission TEXT NOT NULL,
  PRIMARY KEY (role_id, permission)
);

-- Quién tiene qué rol en qué etiqueta: una persona puede tener roles distintos en etiquetas distintas, y
-- varias personas pueden compartir un rol. Una etiqueta sin filas aquí es válida (sin responsable).
CREATE TABLE label_assignments (
  label_id TEXT NOT NULL REFERENCES labels(id),
  role_id TEXT NOT NULL REFERENCES label_roles(id),
  person_id TEXT NOT NULL REFERENCES reviewers(id),
  PRIMARY KEY (label_id, role_id, person_id)
);
CREATE INDEX label_assignments_person ON label_assignments (person_id);
CREATE INDEX label_assignments_role ON label_assignments (role_id);
