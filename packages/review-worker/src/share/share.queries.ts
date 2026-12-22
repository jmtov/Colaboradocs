import type { ShareKind, ShareLink } from '@colaboradocs/review-core';
import { auditStatements } from '@/shared/audit.queries';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** ¿Tiene la forma de un token nuestro? Lo demás ni se busca. */
export const isShareToken = (value: string) => TOKEN_PATTERN.test(value);

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

/** Solo el hash queda en la base: el token tiene 256 bits al azar, no hace falta más. */
async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function createShareLink(
  db: D1Database,
  link: {
    kind: ShareKind;
    resourceId: string;
    actorId: string;
    now: string;
    expiresAt: string;
  },
): Promise<{ id: string; token: string }> {
  const id = crypto.randomUUID();
  const token = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([
    db
      .prepare(
        `INSERT INTO share_links (id, resource_kind, resource_id, token_hash, created_by, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        link.kind,
        link.resourceId,
        await hashToken(token),
        link.actorId,
        link.now,
        link.expiresAt,
      ),
    ...auditStatements(db, link.kind, link.resourceId, link.actorId, link.now, [
      {
        field: 'share_created',
        from: null,
        to: `${id} hasta ${link.expiresAt}`,
      },
    ]),
  ]);
  return { id, token };
}

/** Los enlaces vigentes (ni vencidos ni anulados) de un recurso, del más nuevo al más viejo. */
export async function listShareLinks(
  db: D1Database,
  kind: ShareKind,
  resourceId: string,
  now: string,
): Promise<ShareLink[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.created_at, s.expires_at, r.name AS created_by_name
       FROM share_links s JOIN reviewers r ON r.id = s.created_by
       WHERE s.resource_kind = ? AND s.resource_id = ? AND s.revoked_at IS NULL AND s.expires_at > ?
       ORDER BY s.created_at DESC`,
    )
    .bind(kind, resourceId, now)
    .all<{
      id: string;
      created_at: string;
      expires_at: string;
      created_by_name: string;
    }>();
  return results.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    createdByName: row.created_by_name,
  }));
}

/** Anula un enlace de ese recurso; false si no existe, es de otro recurso o ya estaba anulado. */
export async function revokeShareLink(
  db: D1Database,
  link: { kind: ShareKind; resourceId: string; id: string },
  by: { actorId: string; at: string },
): Promise<boolean> {
  const [update] = await db.batch([
    db
      .prepare(
        `UPDATE share_links SET revoked_at = ?, revoked_by = ?
         WHERE id = ? AND resource_kind = ? AND resource_id = ? AND revoked_at IS NULL`,
      )
      .bind(by.at, by.actorId, link.id, link.kind, link.resourceId),
    // Solo deja rastro si el UPDATE cambió algo.
    db
      .prepare(
        `INSERT INTO audit_events (id, entity_kind, entity_id, actor_id, at, field, from_value, to_value)
         SELECT ?, ?, ?, ?, ?, 'share_revoked', ?, NULL WHERE changes() > 0`,
      )
      .bind(
        crypto.randomUUID(),
        link.kind,
        link.resourceId,
        by.actorId,
        by.at,
        link.id,
      ),
  ]);
  return (update?.meta.changes ?? 0) > 0;
}

/** De qué recurso es el enlace, si sigue vigente. */
export async function findActiveShare(
  db: D1Database,
  token: string,
  now: string,
): Promise<{ kind: string; resourceId: string } | null> {
  const row = await db
    .prepare(
      `SELECT resource_kind, resource_id FROM share_links
       WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?`,
    )
    .bind(await hashToken(token), now)
    .first<{ resource_kind: string; resource_id: string }>();
  return row ? { kind: row.resource_kind, resourceId: row.resource_id } : null;
}
