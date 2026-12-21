import { env, SELF } from 'cloudflare:test';
import { generatePin, hashPin } from '@colaboradocs/review-core';

export const DOCUMENT = 'principios';
export const DEVICE_A = 'device-aaaaaaaaaaaaaaaa';
export const DEVICE_B = 'device-bbbbbbbbbbbbbbbb';
export const DEVICE_C = 'device-cccccccccccccccc';

export type TestReviewer = {
  id: string;
  name: string;
  pin: string;
};

export async function createReviewer(
  name: string,
  options: {
    isAdmin?: boolean;
    isAgent?: boolean;
    maxDevices?: number;
    municipality?: string;
    promotedBy?: string;
  } = {},
): Promise<TestReviewer> {
  const pin = generatePin();
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO reviewers (id, name, pin_hash, is_admin, is_agent, max_devices, municipality, promoted_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      name,
      await hashPin(pin, env.TOKEN_SECRET),
      options.isAdmin ? 1 : 0,
      options.isAgent ? 1 : 0,
      options.maxDevices ?? 2,
      options.municipality ?? null,
      options.promotedBy ?? null,
      new Date().toISOString(),
    )
    .run();
  return { id, name, pin };
}

export function api(path: string, init: RequestInit = {}) {
  return SELF.fetch(`https://colaboradocs.test/api${path}`, init);
}

export async function login(pin: string, deviceId = DEVICE_A) {
  return api('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, deviceId }),
  });
}

export async function tokenFor(reviewer: TestReviewer, deviceId = DEVICE_A) {
  const response = await login(reviewer.pin, deviceId);
  const body = (await response.json()) as { token: string };
  return body.token;
}

export function authed(token: string, path: string, init: RequestInit = {}) {
  return api(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
  });
}

export function postComment(
  token: string,
  body: {
    blockId: string;
    text: string;
    parentId?: string | null;
    blockExcerpt?: string;
  },
) {
  return authed(token, `/documents/${DOCUMENT}/comments`, {
    method: 'POST',
    body: JSON.stringify({ blockExcerpt: 'extracto', parentId: null, ...body }),
  });
}

/** Los nombres son únicos y la base se comparte: vacía todo para empezar de cero. */
export async function resetDatabase() {
  for (const table of [
    'event_signups',
    'signup_attempts',
    'event_materials',
    'event_guests',
    'person_contacts',
    'person_consents',
    'people',
    'events',
    'document_images',
    'deck_files',
    'deck_versions',
    'decks',
    'theme_files',
    'themes',
    'audit_events',
    'idempotency_keys',
    'pins',
    'tasks',
    'item_labels',
    'label_assignments',
    'label_role_permissions',
    'label_roles',
    'labels',
    'label_groups',
    'task_labels',
    'approvals',
    'comment_reads',
    'change_reads',
    'task_reads',
    'comments',
    'devices',
    'avatars',
    'login_failures',
    'document_versions',
    'document_drafts',
    'documents',
    'settings',
  ]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
  await env.DB.prepare('UPDATE reviewers SET promoted_by = NULL').run();
  await env.DB.prepare('DELETE FROM reviewers').run();
}
