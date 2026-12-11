-- Etiquetas con las que nace un documento nuevo: se guardan en el borrador y se aplican al publicarlo.
-- JSON con la lista de ids; vacío si no lleva ninguna.
ALTER TABLE document_drafts ADD COLUMN label_ids TEXT NOT NULL DEFAULT '[]';
