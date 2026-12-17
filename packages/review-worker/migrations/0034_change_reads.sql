-- Hasta qué publicación de cada documento ha visto cada persona (`seq` es el `rowid` de
-- `audit_events`). `document_id = '*'` es «marcar todo como leído». Aditiva.
CREATE TABLE change_reads (
  reviewer_id TEXT NOT NULL REFERENCES reviewers(id),
  document_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  PRIMARY KEY (reviewer_id, document_id)
);

-- Lo publicado antes de la migración cuenta como visto.
CREATE TABLE change_baseline (seq INTEGER NOT NULL);
INSERT INTO change_baseline (seq) SELECT COALESCE(MAX(rowid), 0) FROM audit_events;
