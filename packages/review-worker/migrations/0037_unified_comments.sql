-- Un solo sitio para los comentarios de documentos y de tareas: `entity_kind` y `entity_id` dicen de
-- qué son; `anchor` y `excerpt` son el bloque del documento (NULL en una tarea). Mueve datos.
-- El `rowid` es el cursor de «sin leer»: los de documentos se conservan; los de tareas van después,
-- corridos, y sus marcas de lectura se corren igual.
PRAGMA defer_foreign_keys = true;

CREATE TABLE comments_offset AS SELECT COALESCE(MAX(rowid), 0) AS n FROM comments;

CREATE TABLE comments_new (
  id TEXT PRIMARY KEY,
  entity_kind TEXT NOT NULL CHECK (entity_kind IN ('document', 'task')),
  entity_id TEXT NOT NULL,
  anchor TEXT,
  excerpt TEXT,
  parent_id TEXT REFERENCES comments_new(id),
  reviewer_id TEXT NOT NULL REFERENCES reviewers(id),
  text TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  edited_at TEXT
);

INSERT INTO comments_new
  (rowid, id, entity_kind, entity_id, anchor, excerpt, parent_id, reviewer_id, text,
   resolved_at, created_at, edited_at)
SELECT rowid, id, 'document', document_id, block_id, block_excerpt, parent_id, reviewer_id, text,
       resolved_at, created_at, edited_at
FROM comments ORDER BY rowid;

INSERT INTO comments_new
  (rowid, id, entity_kind, entity_id, reviewer_id, text, created_at, edited_at)
SELECT rowid + (SELECT n FROM comments_offset), id, 'task', task_id, author_id, text, created_at,
       edited_at
FROM task_comments ORDER BY rowid;

UPDATE task_reads SET seq = seq + (SELECT n FROM comments_offset) WHERE item LIKE 'comment:%';
UPDATE task_read_baseline SET comment_seq = comment_seq + (SELECT n FROM comments_offset);

DROP TABLE task_comments;
DROP TABLE comments;
ALTER TABLE comments_new RENAME TO comments;
CREATE INDEX comments_entity ON comments (entity_kind, entity_id, created_at);
DROP TABLE comments_offset;
