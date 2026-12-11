-- «Fijados»: lo que cada persona dejó a mano (documentos, presentaciones, etiquetas). Aditiva: tabla nueva.
-- `kind`: document | deck | label. El contenido se lee de su propia tabla; si desaparece, el fijado se ignora al leer.
CREATE TABLE pins (
  reviewer_id TEXT NOT NULL REFERENCES reviewers(id),
  kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  pinned_at TEXT NOT NULL,
  PRIMARY KEY (reviewer_id, kind, item_id)
);
CREATE INDEX pins_by_reviewer ON pins (reviewer_id, pinned_at);
