-- Autor del borrador: quien lo empezó (`updated_by` es quien lo guardó por última vez). Una persona común solo
-- toca los borradores que empezó; los admins, todos. Los borradores que ya había se atribuyen a quien los guardó.
ALTER TABLE document_drafts ADD COLUMN created_by TEXT REFERENCES reviewers(id);
UPDATE document_drafts SET created_by = updated_by;
