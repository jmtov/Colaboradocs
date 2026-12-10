import {
  canPublishAsAuthor,
  canStartDraft,
  canTouchDraft,
  isLimitedAuthor,
  validateDocument,
  validateLabelIdsInput,
} from '@colaboradocs/review-core';
import { Hono } from 'hono';
import {
  archiveDocument,
  documentExists,
  documentIsActive,
  saveDocument,
} from '@/document/document.queries';
import {
  deleteDraft,
  deleteDraftAtRevision,
  findDraft,
  findDraftAuthorId,
  findDraftOwnerId,
  listDrafts,
  saveDraft,
} from '@/document/drafts.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import {
  labelsByItem,
  missingLabelIds,
  setItemLabels,
} from '@/shared/label.queries';

function isRevision(value: unknown, min: number): value is number {
  return Number.isInteger(value) && (value as number) >= min;
}

/** Reemplazar, archivar, guardar borrador y publicar (el guard de `/admin/*` está en `index.ts`). */
export const documentAdminRoute = new Hono<AppEnv>()
  .put('/admin/documents/:id', async (c) => {
    const id = c.req.param('id');
    const body = await readJsonObject(c);
    if (!body)
      return errorResponse(c, 'invalid_request', ['El cuerpo no es JSON.']);
    const result = validateDocument(body);
    if (!result.ok) return errorResponse(c, 'invalid_request', result.errors);
    if (result.value.id !== id) {
      return errorResponse(c, 'invalid_request', [
        'El id del documento no coincide con el de la ruta.',
      ]);
    }
    const saved = await saveDocument(
      c.env.DB,
      result.value,
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    return c.json(saved, saved.created ? 201 : 200);
  })

  .delete('/admin/documents/:id', async (c) => {
    const archived = await archiveDocument(
      c.env.DB,
      c.req.param('id'),
      new Date().toISOString(),
      c.get('reviewer').id,
    );
    return archived ? c.body(null, 204) : errorResponse(c, 'not_found');
  })

  // Las etiquetas del documento: la lista completa (vacía, las quita). Viven aparte del contenido,
  // así que volver a subir el documento no las pierde.
  .put('/admin/documents/:id/labels', async (c) => {
    const id = c.req.param('id');
    if (!(await documentIsActive(c.env.DB, id))) {
      return errorResponse(c, 'not_found');
    }
    const checked = validateLabelIdsInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { labelIds } = checked.value;
    if ((await missingLabelIds(c.env.DB, labelIds)).length > 0) {
      return errorResponse(c, 'invalid_request', [
        'Alguna etiqueta no existe.',
      ]);
    }
    await setItemLabels(c.env.DB, 'document', id, labelIds);
    return c.json(
      (await labelsByItem(c.env.DB, 'document', [id])).get(id) ?? [],
    );
  })

  // --- Borrador y publicación ---

  // Quien crea documentos (sin ser admin ni agente) ve y toca solo los borradores que empezó; ver
  // `document.permissions.utils.ts`. Un borrador ajeno responde igual que uno que no existe.
  .get('/admin/drafts', async (c) => {
    const reviewer = c.get('reviewer');
    return c.json(
      await listDrafts(
        c.env.DB,
        isLimitedAuthor(reviewer) ? reviewer.id : undefined,
      ),
    );
  })

  .get('/admin/documents/:id/draft', async (c) => {
    const id = c.req.param('id');
    if (
      !canTouchDraft(c.get('reviewer'), await findDraftOwnerId(c.env.DB, id))
    ) {
      return errorResponse(c, 'not_found');
    }
    const draft = await findDraft(c.env.DB, id);
    return draft ? c.json(draft) : errorResponse(c, 'not_found');
  })

  .put('/admin/documents/:id/draft', async (c) => {
    const body = await readJsonObject(c);
    if (!body)
      return errorResponse(c, 'invalid_request', ['El cuerpo no es JSON.']);
    if (!isRevision(body.expectedRevision, 0)) {
      return errorResponse(c, 'invalid_request', [
        '«expectedRevision» tiene que ser un entero desde 0.',
      ]);
    }
    const result = validateDocument(body.content);
    if (!result.ok) return errorResponse(c, 'invalid_request', result.errors);
    if (result.value.id !== c.req.param('id')) {
      return errorResponse(c, 'invalid_request', [
        'El id del documento no coincide con el de la ruta.',
      ]);
    }
    const reviewer = c.get('reviewer');
    if (body.expectedRevision === 0) {
      // Empezar un borrador: quien crea no puede usar el id de un documento que ya existe.
      if (
        !canStartDraft(
          reviewer,
          await documentExists(c.env.DB, result.value.id),
        )
      ) {
        return errorResponse(c, 'forbidden');
      }
    } else if (
      !canTouchDraft(
        reviewer,
        await findDraftOwnerId(c.env.DB, result.value.id),
      )
    ) {
      return errorResponse(c, 'forbidden');
    }
    const saved = await saveDraft(
      c.env.DB,
      result.value,
      body.expectedRevision,
      reviewer.id,
      new Date().toISOString(),
    );
    return saved ? c.json(saved) : errorResponse(c, 'conflict');
  })

  .delete('/admin/documents/:id/draft', async (c) => {
    const id = c.req.param('id');
    if (
      !canTouchDraft(c.get('reviewer'), await findDraftOwnerId(c.env.DB, id))
    ) {
      return errorResponse(c, 'not_found');
    }
    const discarded = await deleteDraft(c.env.DB, id);
    return discarded ? c.body(null, 204) : errorResponse(c, 'not_found');
  })

  .post('/admin/documents/:id/publish', async (c) => {
    const id = c.req.param('id');
    const body = await readJsonObject(c);
    if (!body)
      return errorResponse(c, 'invalid_request', ['El cuerpo no es JSON.']);
    if (!isRevision(body.expectedRevision, 1)) {
      return errorResponse(c, 'invalid_request', [
        '«expectedRevision» tiene que ser un entero desde 1.',
      ]);
    }
    const caller = c.get('reviewer');
    // Quien crea publica solo su borrador de un documento nuevo y sin forzar: reemplazar algo
    // publicado lo hace un admin.
    if (isLimitedAuthor(caller)) {
      const allowed = canPublishAsAuthor(caller, {
        authorId: await findDraftOwnerId(c.env.DB, id),
        documentExists: await documentExists(c.env.DB, id),
        force: body.force === true,
      });
      if (!allowed) return errorResponse(c, 'forbidden');
    }
    // El agente publica solo lo que él mismo dejó como último guardado y sin forzar:
    // si un admin tocó el borrador después, o el documento cambió, decide un admin.
    if (!caller.isAdmin && body.force === true) {
      return errorResponse(c, 'forbidden');
    }
    const draft = await findDraft(c.env.DB, id);
    if (!draft) return errorResponse(c, 'not_found');
    if (
      !caller.isAdmin &&
      (await findDraftAuthorId(c.env.DB, id)) !== caller.id
    ) {
      return errorResponse(c, 'forbidden');
    }
    if (draft.revision !== body.expectedRevision) {
      return errorResponse(c, 'conflict');
    }
    if (draft.stale && body.force !== true) {
      return errorResponse(c, 'draft_stale');
    }
    const saved = await saveDocument(
      c.env.DB,
      draft.content,
      c.get('reviewer').id,
      new Date().toISOString(),
    );
    await deleteDraftAtRevision(c.env.DB, id, draft.revision);
    return c.json(saved, saved.created ? 201 : 200);
  });
