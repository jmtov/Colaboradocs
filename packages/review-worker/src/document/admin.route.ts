import { markdownToDocument } from '@colaboradocs/doc-import/markdown';
import {
  canPublishAsAuthor,
  canStartDraft,
  canTouchDraft,
  isLimitedAuthor,
  validateDocument,
  validateEditorsInput,
  validateLabelIdsInput,
} from '@colaboradocs/review-core';
import { type Context, Hono } from 'hono';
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
import {
  bornLabelEditorStatements,
  canEditDocument,
  findCreatorId,
  setEditors,
} from '@/document/editors.queries';
import { auditStatements } from '@/shared/audit.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse, readJsonObject } from '@/shared/http.utils';
import {
  labelsByItem,
  missingLabelIds,
  setItemLabels,
  setItemLabelsStatements,
} from '@/shared/label.queries';
import {
  invalidAssigneeIds,
  managedLabelIdsFor,
} from '@/shared/label-role.queries';
import { emitLive } from '@/shared/live.utils';

/**
 * Las etiquetas con las que un documento nuevo puede nacer. Un admin o el agente, cualquiera que exista;
 * quien solo crea, únicamente donde tiene `label:content`. Devuelve los ids que no puede poner (vacío: todo bien).
 */
async function forbiddenDraftLabels(
  db: D1Database,
  reviewer: { id: string; isAdmin: boolean; isAgent: boolean },
  labelIds: string[],
): Promise<string[]> {
  if (labelIds.length === 0) return [];
  if (!isLimitedAuthor(reviewer)) return [];
  const allowed = new Set(
    await managedLabelIdsFor(db, reviewer.id, 'label:content'),
  );
  return labelIds.filter((id) => !allowed.has(id));
}

/** Si puede editar el documento. Quien no es un autor limitado ya tiene sus propias reglas: no se pregunta. */
async function editsExisting(
  db: D1Database,
  reviewer: { id: string; isAdmin: boolean; isAgent: boolean },
  id: string,
): Promise<boolean> {
  return isLimitedAuthor(reviewer) && (await canEditDocument(db, reviewer, id));
}

/** `Guía de 2026` -> `guia-de-2026`: el id cuando no se da. */
function idFromTitle(title: string): string {
  const id = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
  return id || 'documento';
}

function isRevision(value: unknown, min: number): value is number {
  return Number.isInteger(value) && (value as number) >= min;
}

/** Guarda el borrador de `routeId` con un cuerpo `{ content, expectedRevision, labelIds? }` ya leído. */
async function putDraft(
  c: Context<AppEnv>,
  routeId: string,
  body: Record<string, unknown>,
) {
  if (!isRevision(body.expectedRevision, 0)) {
    return errorResponse(c, 'invalid_request', [
      '«expectedRevision» tiene que ser un entero desde 0.',
    ]);
  }
  const result = validateDocument(body.content);
  if (!result.ok) return errorResponse(c, 'invalid_request', result.errors);
  if (result.value.id !== routeId) {
    return errorResponse(c, 'invalid_request', [
      'El id del documento no coincide con el de la ruta.',
    ]);
  }
  const reviewer = c.get('reviewer');
  let labelIds: string[] | undefined;
  if ('labelIds' in body) {
    const checked = validateLabelIdsInput(body);
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    labelIds = checked.value.labelIds;
    if ((await missingLabelIds(c.env.DB, labelIds)).length > 0) {
      return errorResponse(c, 'invalid_request', [
        'Alguna etiqueta no existe.',
      ]);
    }
    if ((await forbiddenDraftLabels(c.env.DB, reviewer, labelIds)).length) {
      return errorResponse(c, 'forbidden');
    }
  }
  if (body.expectedRevision === 0) {
    // Empezar un borrador: quien crea no puede usar el id de un documento que ya existe.
    if (
      !canStartDraft(
        reviewer,
        await documentExists(c.env.DB, result.value.id),
        await editsExisting(c.env.DB, reviewer, result.value.id),
      )
    ) {
      return errorResponse(c, 'forbidden');
    }
  } else if (
    !canTouchDraft(
      reviewer,
      await findDraftOwnerId(c.env.DB, result.value.id),
      await editsExisting(c.env.DB, reviewer, result.value.id),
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
    labelIds,
  );
  return saved ? c.json(saved) : errorResponse(c, 'conflict');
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
    emitLive(c, {
      type: 'document',
      documentId: id,
      actorName: c.get('reviewer').name,
    });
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
    const reviewer = c.get('reviewer');
    if (
      !canTouchDraft(
        reviewer,
        await findDraftOwnerId(c.env.DB, id),
        await editsExisting(c.env.DB, reviewer, id),
      )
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
    return putDraft(c, c.req.param('id'), body);
  })

  .post('/admin/documents/import-markdown', async (c) => {
    const body = await readJsonObject(c);
    if (!body)
      return errorResponse(c, 'invalid_request', ['El cuerpo no es JSON.']);
    if (typeof body.markdown !== 'string' || body.markdown.trim() === '') {
      return errorResponse(c, 'invalid_request', [
        '«markdown» tiene que ser el texto del documento.',
      ]);
    }
    const given = body.documentId;
    if (given !== undefined && typeof given !== 'string') {
      return errorResponse(c, 'invalid_request', [
        '«documentId» tiene que ser texto.',
      ]);
    }
    const revision = body.expectedRevision ?? 0;
    const { warnings, ...converted } = markdownToDocument(body.markdown, {
      id: given || 'documento',
    });
    const id = given || idFromTitle(converted.title);
    const saved = await putDraft(c, id, {
      content: { ...converted, id },
      expectedRevision: revision,
    });
    if (!saved.ok) return saved;
    const draft = (await saved.json()) as Record<string, unknown>;
    return c.json({ ...draft, documentId: id, warnings });
  })

  .delete('/admin/documents/:id/draft', async (c) => {
    const id = c.req.param('id');
    const reviewer = c.get('reviewer');
    if (
      !canTouchDraft(
        reviewer,
        await findDraftOwnerId(c.env.DB, id),
        await editsExisting(c.env.DB, reviewer, id),
      )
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
        canEditDocument: await editsExisting(c.env.DB, caller, id),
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
    // Las etiquetas del borrador solo valen para un documento nuevo, y se vuelven a revisar (el rol pudo cambiar).
    const isNew = !(await documentExists(c.env.DB, id));
    const labelIds = isNew ? draft.labelIds : [];
    if ((await forbiddenDraftLabels(c.env.DB, caller, labelIds)).length) {
      return errorResponse(c, 'forbidden');
    }
    const now = new Date().toISOString();
    const saved = await saveDocument(c.env.DB, draft.content, caller.id, now);
    emitLive(c, {
      type: 'document',
      documentId: id,
      actorName: c.get('reviewer').name,
    });
    if (saved.created && labelIds.length > 0) {
      const existing = await missingLabelIds(c.env.DB, labelIds);
      const valid = labelIds.filter((label) => !existing.includes(label));
      await c.env.DB.batch([
        ...setItemLabelsStatements(c.env.DB, 'document', id, valid),
        // Las etiquetas con las que nace quedan como editoras: quienes cuidan el eje lo siguen editando.
        ...bornLabelEditorStatements(c.env.DB, id, valid),
        ...auditStatements(c.env.DB, 'document', id, caller.id, now, [
          { field: 'labels', from: null, to: valid.join(', ') },
        ]),
      ]);
    }
    await deleteDraftAtRevision(c.env.DB, id, draft.revision);
    return c.json(saved, saved.created ? 201 : 200);
  })
  // Quién puede editar el documento: lo cambia quien lo creó o un admin (el guard solo deja entrar a quien crea).
  .put('/admin/documents/:id/editors', async (c) => {
    const id = c.req.param('id');
    const reviewer = c.get('reviewer');
    if (!(await documentIsActive(c.env.DB, id))) {
      return errorResponse(c, 'not_found');
    }
    if (
      !reviewer.isAdmin &&
      (await findCreatorId(c.env.DB, id)) !== reviewer.id
    ) {
      return errorResponse(c, 'forbidden');
    }
    const checked = validateEditorsInput(await readJsonObject(c));
    if (!checked.ok) return errorResponse(c, 'invalid_request', checked.errors);
    const { personIds, labelIds } = checked.value;
    if ((await invalidAssigneeIds(c.env.DB, personIds)).length > 0) {
      return errorResponse(c, 'invalid_request', [
        'Alguna persona no existe o no puede editar.',
      ]);
    }
    if ((await missingLabelIds(c.env.DB, labelIds)).length > 0) {
      return errorResponse(c, 'invalid_request', [
        'Alguna etiqueta no existe.',
      ]);
    }
    await setEditors(
      c.env.DB,
      id,
      personIds,
      labelIds,
      reviewer.id,
      new Date().toISOString(),
    );
    return c.body(null, 204);
  });
