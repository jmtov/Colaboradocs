import {
  DEFAULT_MAX_DEVICES,
  type Reviewer,
  type ReviewerLabel,
} from '@colaboradocs/review-core';

type ReviewerRow = {
  id: string;
  name: string;
  is_admin: number;
  is_agent: number;
  municipality: string | null;
};

type PinRow = ReviewerRow & {
  max_devices: number;
  revoked_at: string | null;
};

function toReviewer(row: ReviewerRow): Reviewer {
  return {
    id: row.id,
    name: row.name,
    isAdmin: row.is_admin === 1,
    isAgent: row.is_agent === 1,
    municipality: row.municipality,
  };
}

export type PinMatch = {
  reviewer: Reviewer;
  maxDevices: number;
};

/** El revisor dueño de ese hash de PIN, si existe y no está revocado. */
export async function findReviewerByPinHash(
  db: D1Database,
  pinHash: string,
): Promise<PinMatch | null> {
  const row = await db
    .prepare(
      'SELECT id, name, is_admin, is_agent, municipality, max_devices, revoked_at FROM reviewers WHERE pin_hash = ?',
    )
    .bind(pinHash)
    .first<PinRow>();
  if (!row || row.revoked_at !== null) return null;
  return {
    reviewer: toReviewer(row),
    maxDevices: row.max_devices || DEFAULT_MAX_DEVICES,
  };
}

/** El revisor del token, solo si sigue activo y el dispositivo está registrado. */
export async function findReviewerForDevice(
  db: D1Database,
  reviewerId: string,
  deviceId: string,
): Promise<Reviewer | null> {
  const row = await db
    .prepare(
      `SELECT r.id, r.name, r.is_admin, r.is_agent, r.municipality
       FROM reviewers r
       JOIN devices d ON d.reviewer_id = r.id
       WHERE r.id = ? AND d.device_id = ? AND r.revoked_at IS NULL`,
    )
    .bind(reviewerId, deviceId)
    .first<ReviewerRow>();
  return row ? toReviewer(row) : null;
}

/** La versión de su imagen de perfil; null si no tiene. */
export async function findAvatarVersion(
  db: D1Database,
  reviewerId: string,
): Promise<string | null> {
  const row = await db
    .prepare('SELECT updated_at FROM avatars WHERE reviewer_id = ?')
    .bind(reviewerId)
    .first<{ updated_at: string }>();
  return row ? row.updated_at : null;
}

export async function isDeviceRegistered(
  db: D1Database,
  reviewerId: string,
  deviceId: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      'SELECT 1 AS found FROM devices WHERE reviewer_id = ? AND device_id = ?',
    )
    .bind(reviewerId, deviceId)
    .first();
  return row !== null;
}

export async function countDevices(
  db: D1Database,
  reviewerId: string,
): Promise<number> {
  const row = await db
    .prepare('SELECT COUNT(*) AS total FROM devices WHERE reviewer_id = ?')
    .bind(reviewerId)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

export async function registerDevice(
  db: D1Database,
  reviewerId: string,
  deviceId: string,
  now: string,
): Promise<void> {
  await db
    .prepare(
      'INSERT OR IGNORE INTO devices (reviewer_id, device_id, first_seen_at) VALUES (?, ?, ?)',
    )
    .bind(reviewerId, deviceId, now)
    .run();
}

export async function countRecentLoginFailures(
  db: D1Database,
  ip: string,
  since: string,
): Promise<number> {
  const row = await db
    .prepare(
      'SELECT COUNT(*) AS total FROM login_failures WHERE ip = ? AND failed_at > ?',
    )
    .bind(ip, since)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

export async function recordLoginFailure(
  db: D1Database,
  ip: string,
  now: string,
  deleteBefore: string,
): Promise<void> {
  await db.batch([
    db
      .prepare('DELETE FROM login_failures WHERE failed_at < ?')
      .bind(deleteBefore),
    db
      .prepare('INSERT INTO login_failures (ip, failed_at) VALUES (?, ?)')
      .bind(ip, now),
  ]);
}

/** Nombre y municipio de cada revisor, por id: para mostrar quién comentó o dio OK. */
export async function listReviewerLabels(
  db: D1Database,
): Promise<Record<string, ReviewerLabel>> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.name, r.municipality, av.updated_at AS avatar_at
       FROM reviewers r LEFT JOIN avatars av ON av.reviewer_id = r.id`,
    )
    .all<{
      id: string;
      name: string;
      municipality: string | null;
      avatar_at: string | null;
    }>();
  return Object.fromEntries(
    results.map((row) => [
      row.id,
      {
        name: row.name,
        municipality: row.municipality,
        avatarAt: row.avatar_at,
      },
    ]),
  );
}

/** Los dispositivos de una persona, del más antiguo al más nuevo, y cuántos le caben. */
export async function listDevices(
  db: D1Database,
  reviewerId: string,
): Promise<{ devices: { id: string; firstSeenAt: string }[]; max: number }> {
  const { results } = await db
    .prepare(
      'SELECT device_id, first_seen_at FROM devices WHERE reviewer_id = ? ORDER BY first_seen_at, device_id',
    )
    .bind(reviewerId)
    .all<{ device_id: string; first_seen_at: string }>();
  const row = await db
    .prepare('SELECT max_devices FROM reviewers WHERE id = ?')
    .bind(reviewerId)
    .first<{ max_devices: number }>();
  return {
    devices: results.map((device) => ({
      id: device.device_id,
      firstSeenAt: device.first_seen_at,
    })),
    max: row?.max_devices || DEFAULT_MAX_DEVICES,
  };
}

/** Quita un dispositivo de la persona; `true` si existía. Su token deja de servir al instante. */
export async function removeDevice(
  db: D1Database,
  reviewerId: string,
  deviceId: string,
): Promise<boolean> {
  const result = await db
    .prepare('DELETE FROM devices WHERE reviewer_id = ? AND device_id = ?')
    .bind(reviewerId, deviceId)
    .run();
  return result.meta.changes > 0;
}

export type StoredAvatar = {
  contentType: string;
  data: Uint8Array<ArrayBuffer>;
};

export async function findAvatar(
  db: D1Database,
  reviewerId: string,
): Promise<StoredAvatar | null> {
  const row = await db
    .prepare('SELECT content_type, data FROM avatars WHERE reviewer_id = ?')
    .bind(reviewerId)
    .first<{ content_type: string; data: number[] | ArrayBuffer }>();
  // D1 entrega un BLOB como lista de números; el entorno de pruebas, a veces como ArrayBuffer.
  return row
    ? { contentType: row.content_type, data: new Uint8Array(row.data) }
    : null;
}

/** Guarda la imagen de perfil (reemplaza la anterior). */
export async function saveAvatar(
  db: D1Database,
  reviewerId: string,
  contentType: string,
  data: ArrayBuffer,
  now: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO avatars (reviewer_id, content_type, data, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (reviewer_id) DO UPDATE SET content_type = excluded.content_type, data = excluded.data, updated_at = excluded.updated_at`,
    )
    .bind(reviewerId, contentType, data, now)
    .run();
}

export async function removeAvatar(
  db: D1Database,
  reviewerId: string,
): Promise<void> {
  await db
    .prepare('DELETE FROM avatars WHERE reviewer_id = ?')
    .bind(reviewerId)
    .run();
}
