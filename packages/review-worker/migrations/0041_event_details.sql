-- Hora, enlace y descripción del evento; etiquetas en eventos.
ALTER TABLE events ADD COLUMN time TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN link TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN description TEXT NOT NULL DEFAULT '';

-- SQLite no deja cambiar un CHECK: se rehace la tabla.
CREATE TABLE item_labels_new (
  kind TEXT NOT NULL CHECK (kind IN ('task', 'document', 'deck', 'event')),
  item_id TEXT NOT NULL,
  label_id TEXT NOT NULL REFERENCES labels(id),
  position INTEGER,
  PRIMARY KEY (kind, item_id, label_id)
);
INSERT INTO item_labels_new (kind, item_id, label_id, position)
SELECT kind, item_id, label_id, position FROM item_labels;
DROP TABLE item_labels;
ALTER TABLE item_labels_new RENAME TO item_labels;
CREATE INDEX item_labels_label ON item_labels (label_id, kind);
