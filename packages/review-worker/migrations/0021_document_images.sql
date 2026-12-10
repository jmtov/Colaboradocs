-- Las imágenes adjuntas de los documentos: ya reducidas por el navegador, en la base. El HTML solo guarda `/api/images/<id>`.
-- Son inmutables (cambiar una imagen es subir otra), así que se pueden cachear sin revalidar.
CREATE TABLE document_images (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/webp', 'image/jpeg', 'image/png')),
  data BLOB NOT NULL,
  uploaded_by TEXT REFERENCES reviewers(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
