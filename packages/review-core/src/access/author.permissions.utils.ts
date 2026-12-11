import type { Reviewer } from '../review/review.types';
import { can } from './permissions.utils';

type DraftViewer = Pick<Reviewer, 'id' | 'isAdmin' | 'isAgent'>;

/**
 * Quien solo tiene `documents:create` (una persona común): crea documentos propios, no toca los de
 * otras personas ni reemplaza nada publicado. Un admin y el agente (que tiene `documents:draft`)
 * siguen sus propias reglas, en las rutas.
 */
export function isLimitedAuthor(viewer: DraftViewer): boolean {
  return !viewer.isAdmin && !can(viewer, 'documents:draft');
}

/**
 * Quién puede ver, guardar o descartar un borrador ya existente: su autor (un limitado), quien puede editar
 * ese documento (`canEditDocument`: lo creó o es editor; ver `document-editors.utils.ts`), o cualquiera que no sea limitado.
 */
export function canTouchDraft(
  viewer: DraftViewer,
  draftAuthorId: string | null,
  canEditDocument = false,
): boolean {
  return (
    !isLimitedAuthor(viewer) || draftAuthorId === viewer.id || canEditDocument
  );
}

/** Quién puede empezar un borrador de ese id: un limitado, solo si no hay ya un documento con él (publicado o archivado) o si puede editarlo. */
export function canStartDraft(
  viewer: DraftViewer,
  documentExists: boolean,
  canEditDocument = false,
): boolean {
  return !isLimitedAuthor(viewer) || !documentExists || canEditDocument;
}

/**
 * Publicar, para un limitado y sin forzar: su borrador de un documento que no existe todavía, o un documento
 * que puede editar. Para quien no lo es, las reglas siguen en la ruta (el agente, por último guardado; un admin, todo).
 */
export function canPublishAsAuthor(
  viewer: DraftViewer,
  draft: {
    authorId: string | null;
    documentExists: boolean;
    force: boolean;
    canEditDocument?: boolean;
  },
): boolean {
  if (draft.force) return false;
  return draft.documentExists
    ? draft.canEditDocument === true
    : draft.authorId === viewer.id;
}
