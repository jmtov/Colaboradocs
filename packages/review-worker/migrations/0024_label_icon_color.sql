-- Un icono y un color por etiqueta (opcionales). El icono es un nombre del registro de iconos de las
-- presentaciones; el color, el id de uno de `LABEL_COLORS` (review-core). Aditiva.
ALTER TABLE labels ADD COLUMN icon TEXT;
ALTER TABLE labels ADD COLUMN color TEXT;
