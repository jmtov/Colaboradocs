-- La imagen de perfil de cada persona: una sola, ya reducida por el navegador (unos pocos KB), en la base.
CREATE TABLE avatars (
  reviewer_id TEXT PRIMARY KEY REFERENCES reviewers(id),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/webp', 'image/jpeg', 'image/png')),
  data BLOB NOT NULL,
  updated_at TEXT NOT NULL
);
