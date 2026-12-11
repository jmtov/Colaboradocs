-- Las imágenes de los documentos admiten también SVG (adjunto, nunca inline). SQLite no cambia un CHECK: se rehace la tabla.
CREATE TABLE document_images_new (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/webp', 'image/jpeg', 'image/png', 'image/svg+xml')),
  data BLOB NOT NULL,
  uploaded_by TEXT REFERENCES reviewers(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
INSERT INTO document_images_new SELECT id, content_type, data, uploaded_by, created_at FROM document_images;
DROP TABLE document_images;
ALTER TABLE document_images_new RENAME TO document_images;
