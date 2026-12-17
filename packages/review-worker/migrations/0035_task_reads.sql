-- Hasta dónde ha visto cada persona los avisos de tareas. `item` es `comment:<tarea>` (seq: el
-- `rowid` de `task_comments`) o `assignment:<tarea>` (seq: el `rowid` de `audit_events`); `comment:*` y
-- `assignment:*` son «marcar todo como leído». Aditiva.
CREATE TABLE task_reads (
  reviewer_id TEXT NOT NULL REFERENCES reviewers(id),
  item TEXT NOT NULL,
  seq INTEGER NOT NULL,
  PRIMARY KEY (reviewer_id, item)
);

-- Lo anterior a la migración cuenta como visto.
CREATE TABLE task_read_baseline (comment_seq INTEGER NOT NULL, event_seq INTEGER NOT NULL);
INSERT INTO task_read_baseline (comment_seq, event_seq)
SELECT (SELECT COALESCE(MAX(rowid), 0) FROM task_comments),
       (SELECT COALESCE(MAX(rowid), 0) FROM audit_events);
