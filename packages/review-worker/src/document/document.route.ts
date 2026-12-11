import type { DocumentAccess } from '@colaboradocs/review-core';
import { Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { CALL_ORIGIN, callRoomName } from '@/document/call.utils';
import {
  documentExists,
  findDocument,
  listDocuments,
  listDocumentVersions,
} from '@/document/document.queries';
import {
  canEditDocument,
  findAuthorship,
  findCreatorId,
  listEditors,
} from '@/document/editors.queries';
import type { AppEnv } from '@/shared/env.types';
import { errorResponse } from '@/shared/http.utils';

/**
 * Leer documentos. La sesión y el id de `/documents/:documentId/*` los exige `index.ts`; la lista
 * no cuelga de un documento y pide la sesión aquí.
 */
export const documentRoute = new Hono<AppEnv>()
  // La home: los documentos y su actividad (no cuelga de uno solo).
  // `?archived=1` trae los archivados y es de admins.
  .get('/documents', requireReviewer, async (c) => {
    if (c.req.query('archived') === '1') {
      if (!c.get('reviewer').isAdmin) return errorResponse(c, 'forbidden');
      return c.json(await listDocuments(c.env.DB, { archived: true }));
    }
    const documents = await listDocuments(c.env.DB);
    // `?label=<id>`: solo los que llevan esa etiqueta.
    const label = c.req.query('label');
    return c.json(
      label
        ? documents.filter((item) => item.labels.some((l) => l.id === label))
        : documents,
    );
  })

  .get('/documents/:documentId/content', async (c) => {
    const document = await findDocument(c.env.DB, c.req.param('documentId'));
    return document ? c.json(document) : errorResponse(c, 'not_found');
  })

  // Quién edita el documento y qué puede hacer quien pregunta (para mostrar «Editar» y la lista de editores).
  .get('/documents/:documentId/access', async (c) => {
    const id = c.req.param('documentId');
    if (!(await documentExists(c.env.DB, id))) {
      return errorResponse(c, 'not_found');
    }
    const viewer = c.get('reviewer');
    const authorship = await findAuthorship(c.env.DB, id);
    const access: DocumentAccess = {
      canEdit: await canEditDocument(c.env.DB, viewer, id),
      canManage:
        viewer.isAdmin || (await findCreatorId(c.env.DB, id)) === viewer.id,
      ...authorship,
      editors: await listEditors(c.env.DB, id),
    };
    return c.json(access);
  })

  .get('/documents/:documentId/versions', async (c) => {
    const versions = await listDocumentVersions(
      c.env.DB,
      c.req.param('documentId'),
    );
    return versions ? c.json(versions) : errorResponse(c, 'not_found');
  })

  // La llamada del documento (Jitsi): la URL de su sala, solo para quien tiene sesión.
  .get('/documents/:documentId/call', async (c) => {
    const room = await callRoomName(
      c.req.param('documentId'),
      c.env.TOKEN_SECRET,
    );
    return c.json({ url: `${CALL_ORIGIN}/${room}` });
  });
