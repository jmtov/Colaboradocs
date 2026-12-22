import { env } from 'cloudflare:test';
import type { CatalogLabel, LabelRole } from '@colaboradocs/review-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  expectFullTimestamps,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

let admin: TestReviewer;
let ana: TestReviewer;
let token: string;

const send = (method: string, path: string, body?: Record<string, unknown>) =>
  authed(token, path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

type Row = {
  entity_id: string;
  actor_id: string;
  field: string;
  from_value: string | null;
  to_value: string | null;
};

async function history(kind: string, entityId?: string) {
  const { results } = await env.DB.prepare(
    `SELECT entity_id, actor_id, field, from_value, to_value FROM audit_events
     WHERE entity_kind = ? AND (? IS NULL OR entity_id = ?) ORDER BY rowid`,
  )
    .bind(kind, entityId ?? null, entityId ?? null)
    .all<Row>();
  return results;
}

afterEach(expectFullTimestamps);

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Admin', { isAdmin: true });
  ana = await createReviewer('Ana');
  token = await tokenFor(admin);
});

describe('historial de personas y acceso', () => {
  it('deja quién, qué y el valor de antes y de después', async () => {
    const patch = (body: Record<string, unknown>) =>
      send('PATCH', `/admin/reviewers/${ana.id}`, body);
    expect((await patch({ isAdmin: true })).status).toBe(204);
    expect((await patch({ isAdmin: false })).status).toBe(204);
    expect((await patch({ maxDevices: 5 })).status).toBe(204);
    expect((await send('POST', `/admin/reviewers/${ana.id}/pin`)).status).toBe(
      200,
    );
    expect(
      (await send('POST', `/admin/reviewers/${ana.id}/devices/reset`)).status,
    ).toBe(204);
    expect((await send('DELETE', `/admin/reviewers/${ana.id}`)).status).toBe(
      204,
    );
    expect(await history('reviewer', ana.id)).toEqual(
      [
        ['admin', 'false', 'true'],
        ['admin', 'true', 'false'],
        ['max_devices', '2', '5'],
        ['pin_reset', null, null],
        ['devices_reset', null, null],
        ['revoked', null, null],
      ].map(([field, from, to]) => ({
        entity_id: ana.id,
        actor_id: admin.id,
        field,
        from_value: from,
        to_value: to,
      })),
    );
  });

  it('crear y devolver el acceso también quedan', async () => {
    const created = await send('POST', '/admin/reviewers', {
      name: 'Luis',
      municipality: 'Pueblo',
      isAdmin: false,
    });
    const { reviewer } = (await created.json()) as { reviewer: { id: string } };
    await send('DELETE', `/admin/reviewers/${reviewer.id}`);
    await send('POST', '/admin/reviewers', {
      name: 'Luis',
      municipality: 'Pueblo',
      isAdmin: true,
    });
    expect(
      (await history('reviewer', reviewer.id)).map((r) => [
        r.field,
        r.to_value,
      ]),
    ).toEqual([
      ['created', 'persona'],
      ['revoked', null],
      ['reactivated', 'admin'],
    ]);
  });

  it('un cambio rechazado no deja fila', async () => {
    const peer = await createReviewer('Par', { isAdmin: true });
    await send('PATCH', `/admin/reviewers/${peer.id}`, { maxDevices: 99 });
    expect(await history('reviewer')).toEqual([]);
  });
});

describe('historial de roles de etiqueta', () => {
  async function createLabel() {
    const response = await send('POST', '/admin/labels', { name: 'Salud' });
    return (await response.json()) as CatalogLabel;
  }
  async function createRole(name: string, permissions: string[]) {
    const response = await send('POST', '/admin/label-roles', {
      name,
      permissions,
    });
    return (await response.json()) as LabelRole;
  }

  it('anota quién tiene qué rol en una etiqueta, solo cuando cambia', async () => {
    const label = await createLabel();
    const role = await createRole('Cuida', ['label:edit']);
    const assign = (list: { roleId: string; personId: string }[]) =>
      send('PUT', `/labels/${label.id}/assignments`, { assignments: list });
    const mine = { roleId: role.id, personId: ana.id };
    expect((await assign([mine])).status).toBe(200);
    expect((await assign([mine])).status).toBe(200);
    expect((await assign([])).status).toBe(200);
    const rows = await history('label', label.id);
    expect(
      rows.map((r) => [r.actor_id, r.field, r.from_value, r.to_value]),
    ).toEqual([
      [admin.id, 'assignments', null, `${role.id}:${ana.id}`],
      [admin.id, 'assignments', `${role.id}:${ana.id}`, null],
    ]);
  });

  it('anota crear, cambiar y borrar un rol', async () => {
    const role = await createRole('Cuida', ['label:edit']);
    await send('PATCH', `/admin/label-roles/${role.id}`, {
      name: 'Cuida más',
      permissions: ['label:edit', 'label:tasks'],
    });
    await send('PATCH', `/admin/label-roles/${role.id}`, {
      name: 'Cuida más',
    });
    await send('DELETE', `/admin/label-roles/${role.id}`);
    expect(
      (await history('label_role', role.id)).map((r) => [
        r.field,
        r.from_value,
        r.to_value,
      ]),
    ).toEqual([
      ['created', null, 'Cuida: label:edit'],
      ['name', 'Cuida', 'Cuida más'],
      ['permissions', 'label:edit', 'label:edit,label:tasks'],
      ['deleted', 'Cuida más: label:edit,label:tasks', null],
    ]);
  });
});
