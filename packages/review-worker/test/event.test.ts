import { createExecutionContext, env, SELF } from 'cloudflare:test';
import type {
  Candidate,
  EventDetail,
  PersonLink,
  PersonMatch,
} from '@colaboradocs/review-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import app from '../src/index';
import {
  authed,
  createReviewer,
  DEVICE_A,
  expectFullTimestamps,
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

/** La base, pero la lectura de una inscripción espera a que hayan llegado `readers` peticiones. */
function holdSignupReads(db: D1Database, readers: number): D1Database {
  let arrived = 0;
  let release = () => {};
  const allArrived = new Promise<void>((resolve) => {
    release = resolve;
  });
  const held = (statement: D1PreparedStatement): D1PreparedStatement =>
    ({
      bind: (...values: unknown[]) => held(statement.bind(...values)),
      first: async () => {
        const row = await statement.first();
        if (++arrived === readers) release();
        await allArrived;
        return row;
      },
    }) as D1PreparedStatement;
  return {
    prepare: (sql: string) =>
      sql.includes('created_at FROM event_signups WHERE id = ?')
        ? held(db.prepare(sql))
        : db.prepare(sql),
    batch: db.batch.bind(db),
  } as D1Database;
}

afterEach(expectFullTimestamps);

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
    // Sin ficha no se le ofrece: enlazarla es de admins.
    expect(await names(markerToken)).toEqual([]);
    expect(await names(adminToken)).toEqual(['Ana', 'Luis', person.name]);
    await addGuest(adminToken, {
      person: { ...person, phone: '3005550000' },
      consent: true,
      reviewerId: admin.id,
    });
    expect(await names(markerToken)).toEqual(['Ana']);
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
      "INSERT OR IGNORE INTO themes (id, name, content, created_at, updated_at) VALUES ('x', 'Tema', '{}', '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z')",
    ).run();
    await env.DB.prepare(
      "INSERT INTO decks (id, title, theme_id, content, created_at, updated_at) VALUES ('d1', 'Charla', 'x', '{}', '2027-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z')",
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

describe('eventos: lo que no puede quien marca ni el agente', () => {
  const teamGuest = async () => {
    const added = await addGuest(adminToken, {
      person,
      consent: true,
      reviewerId: admin.id,
    });
    const [guest] = ((await added.json()) as EventDetail).guests;
    return guest?.id ?? '';
  };

  it('no ve los datos de contacto del equipo, ni al agregarlo ni al buscar su teléfono', async () => {
    const id = await teamGuest();
    const hidden = { phone: '', neighborhood: '', municipality: '' };
    const added = await addGuest(markerToken, { personId: id });
    expect(((await added.json()) as EventDetail).guests[0]).toMatchObject(
      hidden,
    );
    const seen = await authed(markerToken, `/events/${eventId}`);
    expect(((await seen.json()) as EventDetail).guests[0]).toMatchObject(
      hidden,
    );
    const again = await addGuest(markerToken, { person, consent: true });
    const { current } = (await again.json()) as { current: PersonMatch[] };
    expect(current[0]).toMatchObject({ id, neighborhood: '' });
    const all = await authed(adminToken, `/events/${eventId}`);
    expect(((await all.json()) as EventDetail).guests[0]?.phone).toBe(
      '3001234567',
    );
  });

  it('no cambia los datos del equipo', async () => {
    const id = await teamGuest();
    const response = await authed(
      markerToken,
      `/events/${eventId}/guests/${id}`,
      { method: 'PATCH', body: JSON.stringify({ phone: '3000000000' }) },
    );
    expect(response.status).toBe(403);
  });

  it('no enlaza una ficha con un acceso', async () => {
    const added = await addGuest(adminToken, { person, consent: true });
    const [guest] = ((await added.json()) as EventDetail).guests;
    const response = await addGuest(markerToken, {
      personId: guest?.id,
      reviewerId: marker.id,
    });
    expect(response.status).toBe(403);
    const mine = await authed(markerToken, '/me/person');
    expect(await mine.json()).toBeNull();
  });

  it('el agente no invita desde un evento que no puede editar', async () => {
    const agent = await createReviewer('Bot', { isAgent: true });
    const agentToken = await tokenFor(agent, DEVICE_A);
    await addGuest(adminToken, { person, consent: true });
    const own = await post(agentToken, '/admin/events', {
      name: 'Sonda',
      date: '2027-01-05',
      place: 'Sede',
    });
    const { id } = (await own.json()) as { id: string };
    const response = await post(agentToken, `/admin/events/${id}/invite`, {
      fromEventId: eventId,
    });
    expect(response.status).toBe(404);
    const rows = await env.DB.prepare('SELECT * FROM event_guests').all();
    expect(rows.results).toHaveLength(1);
  });

  it('quitar y volver a invitar no revive un enlace anterior', async () => {
    const added = await addGuest(adminToken, { person, consent: true });
    const id = ((await added.json()) as EventDetail).guests[0]?.id ?? '';
    const invite = `/events/${eventId}/guests/${id}/invite`;
    const old = (await (await authed(adminToken, invite)).json()) as {
      token: string;
    };
    await authed(adminToken, `/admin/events/${eventId}/guests/${id}`, {
      method: 'DELETE',
    });
    await addGuest(adminToken, { personId: id });
    const response = await SELF.fetch('https://example.com/api/public/invite', {
      method: 'POST',
      body: JSON.stringify(old),
    });
    expect(response.status).toBe(404);
  });
});

describe('inscripción pública', () => {
  const open = (value = true) =>
    authed(adminToken, `/admin/events/${eventId}/signup`, {
      method: 'PUT',
      body: JSON.stringify({ open: value }),
    });
  const anon = (path: string, body?: unknown, ip = '10.0.0.1') =>
    SELF.fetch(`https://example.com/api/public${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': ip,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const signup = (body: unknown = { person, consent: true }, ip?: string) =>
    anon(`/events/${eventId}/signups`, body, ip);
  const detail = async (token = markerToken) =>
    (await (await authed(token, `/events/${eventId}`)).json()) as EventDetail;
  const rows = async (table: string) =>
    (await env.DB.prepare(`SELECT * FROM ${table}`).all()).results;
  const approve = async (body: unknown = {}) => {
    const [pending] = (await detail()).signups;
    return post(
      markerToken,
      `/events/${eventId}/signups/${pending?.id}/approve`,
      body,
    );
  };
  const inviteOf = async (personId: string) => {
    const response = await authed(
      markerToken,
      `/events/${eventId}/guests/${personId}/invite`,
    );
    return ((await response.json()) as { token: string }).token;
  };

  it('cerrada por omisión; abierta solo muestra el nombre', async () => {
    expect((await anon(`/events/${eventId}`)).status).toBe(404);
    expect((await signup()).status).toBe(404);
    await open();
    expect(await (await anon(`/events/${eventId}`)).json()).toEqual({
      name: 'Reunión',
    });
  });

  it('queda pendiente y cifrada, sin entrar a la lista', async () => {
    await open();
    expect((await signup()).status).toBe(202);
    const event = await detail();
    expect(event.guests).toEqual([]);
    expect(event.signups[0]).toMatchObject({ name: person.name, known: [] });
    expect(JSON.stringify(await rows('event_signups'))).not.toMatch(
      /Rosa|3001234567|Vereda/,
    );
    expect(await rows('people')).toEqual([]);
  });

  it('un teléfono ya guardado responde igual, y solo quien aprueba lo sabe', async () => {
    await addGuest(adminToken, { person, consent: true });
    await open();
    const response = await signup();
    expect([response.status, await response.text()]).toEqual([202, '']);
    const [pending] = (await detail()).signups;
    expect(pending?.known.map((item) => item.name)).toEqual([person.name]);
  });

  it('sin autorización no se guarda', async () => {
    await open();
    expect((await signup({ person })).status).toBe(400);
    expect(await rows('event_signups')).toEqual([]);
  });

  it('limita los envíos por conexión', async () => {
    await open();
    for (let i = 0; i < 5; i++) expect((await signup()).status).toBe(202);
    expect((await signup()).status).toBe(429);
    expect((await signup(undefined, '10.0.0.2')).status).toBe(202);
  });

  it('cuenta juntas las direcciones de un mismo bloque IPv6', async () => {
    await open();
    for (let i = 0; i < 5; i++) await signup(undefined, `2001:db8:1:2::${i}`);
    expect((await signup(undefined, '2001:db8:1:2:a:b:c:d')).status).toBe(429);
    expect((await signup(undefined, '2001:db8:1:3::1')).status).toBe(202);
  });

  it('con el cupo lleno no recibe más, aunque sea otra conexión', async () => {
    await open();
    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200)
       INSERT INTO event_signups (id, event_id, data_enc, phone_hash, created_at)
       SELECT 'p' || i, ?1, 'x', 'x', '2027-01-01T00:00:00.000Z' FROM n`,
    )
      .bind(eventId)
      .run();
    expect((await signup()).status).toBe(429);
    expect(await rows('event_signups')).toHaveLength(200);
  });

  it('aprobar la pasa a invitada; elegir una guardada no la duplica ni la cambia', async () => {
    const added = await addGuest(adminToken, { person, consent: true });
    const [saved] = ((await added.json()) as EventDetail).guests;
    await open();
    await signup({ person: { ...person, name: 'Impostor' }, consent: true });
    expect((await approve({ personId: 'otra' })).status).toBe(400);
    expect((await approve({ personId: saved?.id })).status).toBe(200);
    const event = await detail();
    expect(event.signups).toEqual([]);
    expect(event.guests.map((guest) => guest.name)).toEqual([person.name]);
    expect(await rows('people')).toHaveLength(1);
  });

  it('aprobarla dos veces a la vez crea una sola persona', async () => {
    await open();
    await signup();
    const [pending] = (await detail()).signups;
    const path = `/events/${eventId}/signups/${pending?.id}/approve`;
    // Las dos leen la inscripción antes de que ninguna escriba.
    const db = holdSignupReads(env.DB, 2);
    const approveOnce = async () =>
      app.fetch(
        new Request(`https://example.com/api${path}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${markerToken}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
        }),
        { ...env, DB: db },
        createExecutionContext(),
      );
    const statuses = (await Promise.all([approveOnce(), approveOnce()])).map(
      (response) => response.status,
    );
    expect(statuses.sort()).toEqual([200, 404]);
    expect(await rows('people')).toHaveLength(1);
    expect(await rows('person_contacts')).toHaveLength(1);
    expect(await rows('person_consents')).toHaveLength(1);
    expect(await rows('event_guests')).toHaveLength(1);
    expect(await rows('event_signups')).toEqual([]);
  });

  it('el enlace personal da el evento y deja de servir al anularlo', async () => {
    await open();
    await signup();
    const approved = (await (await approve()).json()) as EventDetail;
    const id = approved.guests[0]?.id ?? '';
    const token = await inviteOf(id);
    const seen = await anon('/invite', { token });
    expect(await seen.json()).toEqual({
      name: 'Reunión',
      date: '2027-01-05',
      time: '',
      place: 'Sede',
      link: '',
      description: '',
    });
    expect((await anon('/invite', { token: `${token}x` })).status).toBe(404);
    await authed(markerToken, `/events/${eventId}/guests/${id}/invite`, {
      method: 'DELETE',
    });
    expect((await anon('/invite', { token })).status).toBe(404);
    expect((await anon('/invite', { token: await inviteOf(id) })).status).toBe(
      200,
    );
  });

  it('pasada la fecha se cierra, se borran los pendientes y el enlace muere', async () => {
    await open();
    await signup();
    await approve();
    const id = (await detail()).guests[0]?.id ?? '';
    const token = await inviteOf(id);
    await signup();
    await env.DB.prepare("UPDATE events SET date = '2020-01-01'").run();
    expect((await anon(`/events/${eventId}`)).status).toBe(404);
    expect((await anon('/invite', { token })).status).toBe(404);
    expect((await detail()).signups).toEqual([]);
    expect(await rows('event_signups')).toEqual([]);
  });

  it('abrirla es de admins, y el agente no ve los pendientes', async () => {
    const path = `/admin/events/${eventId}/signup`;
    const body = JSON.stringify({ open: true });
    expect(
      (await authed(markerToken, path, { method: 'PUT', body })).status,
    ).toBe(403);
    await open();
    await signup();
    const agent = await createReviewer('Claude', { isAgent: true });
    const token = await tokenFor(agent, DEVICE_A);
    const response = await authed(token, `/admin/events/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Otra' }),
    });
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain(person.name);
    expect((await authed(token, `/events/${eventId}`)).status).toBe(404);
  });
});

describe('dirección de inscripción', () => {
  const create = async (body: object) => {
    const response = await post(adminToken, '/admin/events', {
      name: 'Planeación 2027',
      date: '2027-02-01',
      place: 'Sede',
      ...body,
    });
    return response;
  };
  const slugOf = async (response: Response) => {
    const { id } = (await response.json()) as { id: string };
    const detail = await authed(adminToken, `/events/${id}`);
    return { id, slug: ((await detail.json()) as EventDetail).slug };
  };
  const open = (id: string) =>
    authed(adminToken, `/admin/events/${id}/signup`, {
      method: 'PUT',
      body: JSON.stringify({ open: true }),
    });
  const publicName = async (key: string) =>
    (await SELF.fetch(`https://example.com/api/public/events/${key}`)).status;

  it('sale del nombre, sin repetirse, y sirve para inscribirse igual que el id', async () => {
    const first = await slugOf(await create({}));
    const second = await slugOf(await create({}));
    expect([first.slug, second.slug]).toEqual([
      'planeacion-2027',
      'planeacion-2027-2027-02-01',
    ]);
    await open(first.id);
    expect(await publicName('planeacion-2027')).toBe(200);
    expect(await publicName(first.id)).toBe(200);
  });

  it('se puede cambiar, sin pisar la de otro, y la anterior deja de servir', async () => {
    const first = await slugOf(await create({}));
    const other = await slugOf(await create({ slug: 'Otra Cosa' }));
    expect(other.slug).toBe('otra-cosa');
    await open(first.id);
    const patch = (slug: string) =>
      authed(adminToken, `/admin/events/${first.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ slug }),
      });
    expect((await patch('otra-cosa')).status).toBe(409);
    expect((await patch('enero')).status).toBe(200);
    expect(await publicName('enero')).toBe(200);
    expect(await publicName('planeacion-2027')).toBe(404);
  });

  it('un evento de antes la recibe al abrir la inscripción', async () => {
    await env.DB.prepare('UPDATE events SET slug = NULL').run();
    await open(eventId);
    expect(await publicName('reunion')).toBe(200);
  });
});
