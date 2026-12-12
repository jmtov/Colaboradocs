/** Una respuesta buena guardada bajo una clave de idempotencia. */
export type StoredResponse = {
  method: string;
  path: string;
  status: number;
  body: string;
};

/** Cuánto se recuerda una clave: lo que dura una sesión sin red razonable. */
export const IDEMPOTENCY_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function findStoredResponse(
  db: D1Database,
  reviewerId: string,
  key: string,
): Promise<StoredResponse | null> {
  return await db
    .prepare(
      'SELECT method, path, status, body FROM idempotency_keys WHERE reviewer_id = ? AND key = ?',
    )
    .bind(reviewerId, key)
    .first<StoredResponse>();
}

/** Guarda la respuesta (la primera gana si dos llegan a la vez) y purga las que ya pasaron su plazo. */
export async function storeResponse(
  db: D1Database,
  reviewerId: string,
  key: string,
  response: StoredResponse,
  nowMs: number,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO idempotency_keys (reviewer_id, key, method, path, status, body, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        reviewerId,
        key,
        response.method,
        response.path,
        response.status,
        response.body,
        new Date(nowMs).toISOString(),
      ),
    db
      .prepare('DELETE FROM idempotency_keys WHERE created_at < ?')
      .bind(new Date(nowMs - IDEMPOTENCY_TTL_MS).toISOString()),
  ]);
}
