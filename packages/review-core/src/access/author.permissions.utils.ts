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

/** Quién puede ver, guardar o descartar un borrador ya existente: su autor (un limitado), o cualquiera que no lo sea. */
export function canTouchDraft(
  viewer: DraftViewer,
  draftAuthorId: string | null,
): boolean {
  return !isLimitedAuthor(viewer) || draftAuthorId === viewer.id;
}

/** Quién puede empezar un borrador de ese id: un limitado, solo si no hay ya un documento con él (publicado o archivado). */
export function canStartDraft(
  viewer: DraftViewer,
  documentExists: boolean,
): boolean {
  return !isLimitedAuthor(viewer) || !documentExists;
}

/**
 * Publicar, para un limitado: solo su borrador, de un documento que no existe todavía y sin forzar.
 * Para quien no lo es, las reglas siguen en la ruta (el agente, por último guardado; un admin, todo).
 */
export function canPublishAsAuthor(
  viewer: DraftViewer,
  draft: { authorId: string | null; documentExists: boolean; force: boolean },
): boolean {
  return draft.authorId === viewer.id && !draft.documentExists && !draft.force;
}
