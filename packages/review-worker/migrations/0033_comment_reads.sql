-- Hasta dónde ha leído cada persona cada hilo (`seq` es el `rowid` de `comments`), para contar lo
-- nuevo igual en todos sus dispositivos. `thread_id = '*'` es «marcar todo como leído». Aditiva.
CREATE TABLE comment_reads (
  reviewer_id TEXT NOT NULL REFERENCES reviewers(id),
  thread_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  PRIMARY KEY (reviewer_id, thread_id)
);

-- Lo anterior a la migración cuenta como leído: si no, todos empezarían con la historia entera.
CREATE TABLE comment_baseline (seq INTEGER NOT NULL);
INSERT INTO comment_baseline (seq) SELECT COALESCE(MAX(rowid), 0) FROM comments;
