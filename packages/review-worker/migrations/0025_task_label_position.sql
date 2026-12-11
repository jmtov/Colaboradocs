-- Orden de la lista de tareas de una etiqueta (un eje): cada tarea lleva su lugar en cada etiqueta que tiene,
-- porque una tarea con dos etiquetas puede ir en lugares distintos de cada lista. Aditiva: sin posición
-- (NULL) una tarea va después de las que sí la tienen, por fecha y creación como hasta ahora. Solo se usa para
-- `kind = 'task'`; en documentos y presentaciones queda en NULL.
ALTER TABLE item_labels ADD COLUMN position INTEGER;
