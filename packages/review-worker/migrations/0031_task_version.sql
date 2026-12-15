-- Versión de cada tarea: sube en cada cambio. Con ella, quien trabajó sin red puede mandar el cambio
-- con la versión que vio (`expectedVersion`) y el servidor detecta si otra persona la tocó mientras tanto (409).
-- Aditiva: las tareas existentes empiezan en 1 y el código anterior sigue funcionando (no la lee).
ALTER TABLE tasks ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
