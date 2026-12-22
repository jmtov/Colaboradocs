import {
  DEFAULT_SHARE_DAYS,
  isShareKind,
  SHARE_DAYS,
  type ShareKind,
} from '@colaboradocs/review-core';
import { type Context, Hono } from 'hono';
import { requireReviewer } from '@/access/auth.middleware';
import { canEdit } from '@/access/editors.queries';
import {
  createShareLink,
  findActiveShare,
  isShareToken,
  listShareLinks,
  revokeShareLink,
} from '@/share/share.queries';
import type { AppEnv } from '@/shared/env.types';
import { UPLOADED_FILE_HEADERS } from '@/shared/file.constants';
import { errorResponse, readJsonObject } from '@/shared/http.utils';

/** Un archivo ya listo para servir. */
export type SharedFile = {
  contentType: string;
  bytes: Uint8Array<ArrayBuffer>;
};

/**
 * Qué muestra cada tipo de recurso a quien abre su enlace. Cada tipo decide qué oculta: este módulo no sabe de
 * presentaciones ni de nada más, solo de enlaces. Para compartir otro tipo: registrar su resolver en `index.ts`.
 */
export type ShareResolver = {
  /** Lo que ve quien abre el enlace, **ya sin lo privado**; null si ya no se puede ver (no existe, archivado, sin publicar). */
  load(db: D1Database, resourceId: string): Promise<unknown | null>;
  /** Un archivo que ese contenido usa (`path` ya viene con forma de ruta segura); null si no existe. */
  file(
    db: D1Database,
    resourceId: string,
    path: string,
  ): Promise<SharedFile | null>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const PRIVATE_HEADERS = {
  // Anular un enlace tiene que cortarlo ya: nada de copias compartidas.
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
};

/**
 * Enlaces para ver algo sin PIN. Crear, listar y anular: quien edita ese recurso (nunca el agente). Abrir el
 * enlace: cualquiera que tenga el token, que es aleatorio, se guarda solo como hash y vence.
 */
export function createShareRoute(resolvers: Record<ShareKind, ShareResolver>) {
  async function manage(c: Context<AppEnv>) {
    const kind = c.req.param('kind') ?? '';
    const resourceId = c.req.param('id') ?? '';
    const reviewer = c.get('reviewer');
    if (!isShareKind(kind)) return errorResponse(c, 'not_found');
    // Compartir hacia afuera no se delega al agente.
    if (reviewer.isAgent) return errorResponse(c, 'forbidden');
    if (!(await canEdit(c.env.DB, reviewer, { type: kind, id: resourceId }))) {
      return errorResponse(c, 'forbidden');
    }
    if ((await resolvers[kind].load(c.env.DB, resourceId)) === null) {
      return errorResponse(c, 'not_found');
    }
    return { kind, resourceId, reviewer };
  }

  return (
    new Hono<AppEnv>()
      .get('/shares/:kind/:id', requireReviewer, async (c) => {
        const found = await manage(c);
        if (found instanceof Response) return found;
        return c.json(
          await listShareLinks(
            c.env.DB,
            found.kind,
            found.resourceId,
            new Date().toISOString(),
          ),
        );
      })

      .post('/shares/:kind/:id', requireReviewer, async (c) => {
        const found = await manage(c);
        if (found instanceof Response) return found;
        const body = await readJsonObject(c);
        const days = body?.days ?? DEFAULT_SHARE_DAYS;
        if (
          typeof days !== 'number' ||
          !(SHARE_DAYS as readonly number[]).includes(days)
        ) {
          return errorResponse(c, 'invalid_request', [
            `La duración es de ${SHARE_DAYS.join(', ')} días.`,
          ]);
        }
        const now = new Date();
        const expiresAt = new Date(now.getTime() + days * DAY_MS).toISOString();
        const { id, token } = await createShareLink(c.env.DB, {
          kind: found.kind,
          resourceId: found.resourceId,
          actorId: found.reviewer.id,
          now: now.toISOString(),
          expiresAt,
        });
        return c.json({ id, token, expiresAt }, 201);
      })

      .delete('/shares/:kind/:id/:linkId', requireReviewer, async (c) => {
        const found = await manage(c);
        if (found instanceof Response) return found;
        const revoked = await revokeShareLink(
          c.env.DB,
          {
            kind: found.kind,
            resourceId: found.resourceId,
            id: c.req.param('linkId'),
          },
          { actorId: found.reviewer.id, at: new Date().toISOString() },
        );
        return revoked ? c.body(null, 204) : errorResponse(c, 'not_found');
      })

      // Sin sesión. Un token que no sirve (mal formado, vencido, anulado o de algo que ya no se ve) da siempre lo mismo.
      .get('/public/share/:token', async (c) => {
        const target = await resolve(c);
        if (!target) return deny(c);
        const content = await resolvers[target.kind].load(
          c.env.DB,
          target.resourceId,
        );
        if (content === null) return deny(c);
        return c.json({ kind: target.kind, content }, 200, PRIVATE_HEADERS);
      })

      .get('/public/share/:token/files/*', async (c) => {
        const target = await resolve(c);
        if (!target) return deny(c);
        const path = c.req.path.split('/files/')[1] ?? '';
        const file = await resolvers[target.kind].file(
          c.env.DB,
          target.resourceId,
          path,
        );
        if (!file) return deny(c);
        return new Response(file.bytes, {
          headers: {
            'Content-Type': file.contentType,
            ...PRIVATE_HEADERS,
            ...UPLOADED_FILE_HEADERS,
          },
        });
      })
  );

  async function resolve(c: Context<AppEnv>) {
    const token = c.req.param('token') ?? '';
    if (!isShareToken(token)) return null;
    const found = await findActiveShare(
      c.env.DB,
      token,
      new Date().toISOString(),
    );
    return found && isShareKind(found.kind)
      ? { kind: found.kind, resourceId: found.resourceId }
      : null;
  }

  function deny(c: Context<AppEnv>) {
    c.header('Cache-Control', 'no-store');
    return errorResponse(c, 'not_found');
  }
}
