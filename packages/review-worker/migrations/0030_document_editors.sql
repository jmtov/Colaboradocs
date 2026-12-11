-- Quién puede editar un documento publicado, además de admins y de quien lo creó (`documents.created_by`).
-- `kind = 'person'`: `ref_id` es una persona. `kind = 'label'`: `ref_id` es una etiqueta, y editan quienes
-- tienen `label:content` en ella. Sin filas: solo admins y quien lo creó.
CREATE TABLE document_editors (
  document_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('person', 'label')),
  ref_id TEXT NOT NULL,
  PRIMARY KEY (document_id, kind, ref_id)
);
CREATE INDEX document_editors_ref ON document_editors (kind, ref_id);
