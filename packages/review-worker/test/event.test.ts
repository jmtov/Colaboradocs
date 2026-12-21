import { env } from 'cloudflare:test';
import type {
  Candidate,
  EventDetail,
  PersonLink,
  PersonMatch,
} from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  authed,
  createReviewer,
  DEVICE_A,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

let admin: TestReviewer;
let marker: TestReviewer;
let adminToken: string;
let markerToken: string;
let eventId: string;

const person = {
  name: 'Rosa Prueba',
  phone: '300 123 4567',
  neighborhood: 'Vereda Uno',
  municipality: 'Pueblo',
};

const post = (token: string, path: string, body: unknown = {}) =>
  authed(token, path, { method: 'POST', body: JSON.stringify(body) });

const addGuest = (token: string, body: unknown) =>
  post(token, `/events/${eventId}/guests`, body);

beforeEach(async () => {
  await resetDatabase();
  admin = await createReviewer('Ana', { isAdmin: true });
  marker = await createReviewer('Luis');
  adminToken = await tokenFor(admin, DEVICE_A);
  markerToken = await tokenFor(marker, DEVICE_A);
  const created = await post(adminToken, '/admin/events', {
    name: 'Reunión',
    date: '2027-01-05',
    place: 'Sede',
  });
  eventId = ((await created.json()) as { id: string }).id;
  await authed(adminToken, `/admin/events/${eventId}/editors`, {
    method: 'PUT',
    body: JSON.stringify({ personIds: [marker.id], labelIds: [] }),
  });
});

describe('eventos: datos personales', () => {
  it('en la base no queda nada legible, y quien marca los lee', async () => {
    const response = await addGuest(markerToken, { person, consent: true });
    expect(response.status).toBe(200);
    const [guest] = ((await response.json()) as EventDetail).guests;
    expect(guest).toMatchObject({ name: person.name, phone: '3001234567' });

    const dump: unknown[] = [];
    for (const table of ['people', 'person_contacts', 'person_consents']) {
      const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
      expect(results).toHaveLength(1);
      dump.push(results);
    }
    expect(JSON.stringify(dump)).not.toMatch(/Rosa|3001234567|Vereda|Pueblo/);
  });

  it('sin autorización no se guarda', async () => {
    expect((await addGuest(adminToken, { person })).status).toBe(400);
  });

  it('un teléfono repetido responde con quién es, sin el número', async () => {
    await addGuest(adminToken, { person, consent: true });
    const again = await addGuest(adminToken, {
      person: { ...person, name: 'Otra', phone: '+57 3001234567' },
      consent: true,
    });
    expect(again.status).toBe(409);
    const { current } = (await again.json()) as { current: PersonMatch[] };
    expect(current.map((match) => match.name)).toEqual([person.name]);
    expect(current[0]).not.toHaveProperty('phone');
  });

  it('quien marca ve al equipo, pero no a las demás personas guardadas', async () => {
    await addGuest(adminToken, { person, consent: true });
    const names = async (token: string) => {
      const response = await authed(token, `/events/${eventId}/candidates`);
      return ((await response.json()) as Candidate[]).map((item) => item.name);
    };
    expect(await names(markerToken)).toEqual(['Ana', 'Luis']);
    expect(await names(adminToken)).toEqual(['Ana', 'Luis', person.name]);
  });

  it('alguien del equipo queda enlazado y la segunda vez no se duplica', async () => {
    const first = await addGuest(adminToken, {
      person,
      consent: true,
      reviewerId: marker.id,
    });
    const [guest] = ((await first.json()) as EventDetail).guests;
    expect(guest?.isTeam).toBe(true);
    await addGuest(adminToken, {
      person: { ...person, phone: '3009999999' },
      consent: true,
      reviewerId: marker.id,
    });
    const rows = await env.DB.prepare('SELECT id FROM people').all();
    expect(rows.results).toHaveLength(1);
  });

  it('exportar es de admins y queda anotado', async () => {
    await addGuest(adminToken, { person, consent: true });
    const path = `/admin/events/${eventId}/export`;
    expect((await post(markerToken, path)).status).toBe(403);
    expect((await post(adminToken, path)).status).toBe(200);
    const log = await env.DB.prepare(
      "SELECT actor_id, to_value FROM audit_events WHERE field = 'exported'",
    ).all();
    expect(log.results).toEqual([
      { actor_id: admin.id, to_value: '1 personas' },
    ]);
  });

  it('borrar sus datos no deja rastro suyo', async () => {
    const added = await addGuest(adminToken, { person, consent: true });
    const [guest] = ((await added.json()) as EventDetail).guests;
    await authed(adminToken, `/admin/people/${guest?.id}`, {
      method: 'DELETE',
    });
    for (const table of ['people', 'person_contacts', 'person_consents']) {
      const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all();
      expect(results).toHaveLength(0);
    }
  });
});

describe('eventos: materiales', () => {
  const addDeck = async () => {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO themes (id, name, content, created_at, updated_at) VALUES ('x', 'Tema', '{}', '2027-01-01', '2027-01-01')",
    ).run();
    await env.DB.prepare(
      "INSERT INTO decks (id, title, theme_id, content, created_at, updated_at) VALUES ('d1', 'Charla', 'x', '{}', '2027-01-01', '2027-01-01')",
    ).run();
  };
  const attach = (token: string, body: unknown) =>
    post(token, `/admin/events/${eventId}/materials`, body);

  it('un admin asocia y quita; quien marca los ve y no puede tocarlos', async () => {
    await addDeck();
    const material = { kind: 'deck', id: 'd1' };
    expect((await attach(markerToken, material)).status).toBe(403);
    expect((await attach(adminToken, material)).status).toBe(200);
    expect((await attach(adminToken, material)).status).toBe(200);
    const seen = await authed(markerToken, `/events/${eventId}`);
    expect(((await seen.json()) as EventDetail).materials).toEqual([material]);
    const removed = await authed(
      adminToken,
      `/admin/events/${eventId}/materials/deck/d1`,
      { method: 'DELETE' },
    );
    expect(((await removed.json()) as EventDetail).materials).toEqual([]);
    const deck = await env.DB.prepare('SELECT id FROM decks').all();
    expect(deck.results).toHaveLength(1);
  });

  it('no asocia algo que no existe', async () => {
    const response = await attach(adminToken, { kind: 'document', id: 'nada' });
    expect(response.status).toBe(404);
  });
});

describe('datos de contacto fuera del evento', () => {
  const put = (token: string, path: string, body: unknown) =>
    authed(token, path, { method: 'PUT', body: JSON.stringify(body) });
  const count = async (table: string) =>
    (await env.DB.prepare(`SELECT * FROM ${table}`).all()).results.length;
  const linkOf = async (response: Response) =>
    (await response.json()) as PersonLink;
  /** Alguien guardado desde un evento, sin enlace y con asistencia. */
  const savedGuest = async () => {
    const response = await addGuest(adminToken, {
      person,
      consent: true,
      attended: true,
    });
    const [guest] = ((await response.json()) as EventDetail).guests;
    if (!guest) throw new Error('no se guardó');
    return guest.id;
  };

  it('cada quien guarda lo suyo y el mismo teléfono no le muestra a nadie más', async () => {
    await savedGuest();
    const mine = { ...person, name: 'Luis' };
    expect(
      (await put(markerToken, '/me/person', { person: mine })).status,
    ).toBe(400);
    const saved = await put(markerToken, '/me/person', {
      person: mine,
      consent: true,
    });
    expect(saved.status).toBe(200);
    expect(await saved.text()).not.toContain('Rosa');
    const read = await authed(markerToken, '/me/person');
    expect(await read.json()).toMatchObject({ name: 'Luis' });
    expect(await count('people')).toBe(2);
    await authed(markerToken, '/me/person', { method: 'DELETE' });
    expect(await count('people')).toBe(1);
  });

  it('el agente no tiene datos propios ni ve los de nadie', async () => {
    const agent = await createReviewer('Claude', { isAgent: true });
    const token = await tokenFor(agent, DEVICE_A);
    expect((await authed(token, '/me/person')).status).toBe(403);
    const other = `/admin/people/by-reviewer/${marker.id}`;
    expect((await authed(token, other)).status).toBe(403);
  });

  it('la ficha de otra persona es solo de admins', async () => {
    const path = `/admin/people/by-reviewer/${marker.id}`;
    expect((await authed(markerToken, path)).status).toBe(403);
    expect((await authed(adminToken, path)).status).toBe(200);
  });

  it('un admin junta las dos fichas sin perder la asistencia', async () => {
    const savedId = await savedGuest();
    const path = `/admin/people/by-reviewer/${marker.id}`;
    const link = await linkOf(
      await put(adminToken, path, { person, consent: true }),
    );
    expect(link.duplicates.map((item) => item.id)).toEqual([savedId]);
    const keep = link.person?.id;
    const merged = await linkOf(
      await post(adminToken, `${path}/choose`, { keep, drop: savedId }),
    );
    expect(merged).toMatchObject({ person: { id: keep }, duplicates: [] });
    const guests = await env.DB.prepare(
      'SELECT person_id, attended_at IS NOT NULL AS attended FROM event_guests',
    ).all();
    expect(guests.results).toEqual([{ person_id: keep, attended: 1 }]);
    expect(await count('people')).toBe(1);
  });

  it('no toca la ficha de otro acceso', async () => {
    const own = await linkOf(
      await put(adminToken, `/admin/people/by-reviewer/${admin.id}`, {
        person,
        consent: true,
      }),
    );
    const response = await post(
      adminToken,
      `/admin/people/by-reviewer/${marker.id}/choose`,
      { keep: own.person?.id },
    );
    expect(response.status).toBe(400);
    expect(await count('people')).toBe(1);
  });
});
