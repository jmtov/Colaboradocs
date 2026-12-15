-- Respuestas buenas guardadas por clave de idempotencia. Un cliente que trabajó sin red manda cada operación
-- con una clave estable (`Idempotency-Key`); si la respuesta se perdió y reenvía, el servidor devuelve la misma
-- en vez de repetir el cambio (un comentario duplicado, o un 409 contra su propio cambio). Solo se guardan las
-- respuestas 2xx: lo rechazado se vuelve a evaluar al reintentar. Aditiva; se purga pasados 30 días.
CREATE TABLE idempotency_keys (
  reviewer_id TEXT NOT NULL,
  key TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (reviewer_id, key)
);
CREATE INDEX idempotency_keys_created ON idempotency_keys (created_at);
