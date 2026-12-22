import { env, SELF } from 'cloudflare:test';
import {
  type DocumentContent,
  permissionForAdminRoute,
  ROLE_PERMISSIONS,
  type Task,
} from '@colaboradocs/review-core';
import { neutralTheme } from '@colaboradocs/themes';
import { beforeEach, describe, expect, it } from 'vitest';
import type { UtcpManual, UtcpTool } from '../src/utcp/utcp.types';

import {
  authed,
  createReviewer,
  DEVICE_A,
  DEVICE_B,
  DEVICE_C,
  resetDatabase,
  type TestReviewer,
  tokenFor,
} from './helpers';

const ORIGIN = 'https://colaboradocs.test';

async function manual(): Promise<UtcpManual> {
  const response = await SELF.fetch(`${ORIGIN}/api/utcp`);
  expect(response.status).toBe(200);
  return (await response.json()) as UtcpManual;
}

function find(m: UtcpManual, name: string): UtcpTool {
  const found = m.tools.find((item) => item.name === name);
  if (!found) throw new Error(`El manual no tiene la herramienta ${name}.`);
  return found;
}

/** Un cliente UTCP mínimo: llama una herramienta tal como la describe su plantilla. */
async function call(
  item: UtcpTool,
  args: Record<string, unknown>,
  token?: string,
): Promise<Response> {
  const template = item.tool_call_template;
  const rest = { ...args };
  let url = template.url.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = rest[key];
    delete rest[key];
    return encodeURIComponent(String(value));
  });
  let body: string | undefined;
  if (template.body_field) {
    body = JSON.stringify(rest[template.body_field]);
    delete rest[template.body_field];
  }
  const query = new URLSearchParams(rest as Record<string, string>).toString();
  if (query) url += `?${query}`;
  const headers: Record<string, string> = {};
  if (body)
    headers['Content-Type'] = template.content_type ?? 'application/json';
  if (template.auth && token)
    headers[template.auth.var_name] = `Bearer ${token}`;
  return SELF.fetch(url, { method: template.http_method, headers, body });
}

function sampleDocument(id: string): DocumentContent {
  return {
    id,
    title: `Documento ${id}`,
    version: '0.1',
    updated: '2026-11-10',
    sources: [],
    sections: [
      {
        id: 'a',
        num: '1',
        title: 'A',
        status: 'borrador',
        html: '<p>Hola</p>',
      },
    ],
  };
}

describe('manual UTCP: forma', () => {
  it('es público y declara versión, información y herramientas', async () => {
    const m = await manual();
    expect(m.utcp_version).toBe('1.0.1');
    expect(m.info.title).toBe('Colaboradocs');
    expect(m.tools.length).toBeGreaterThan(0);
  });

  it('cada herramienta es coherente consigo misma', async () => {
    const m = await manual();
    expect(new Set(m.tools.map((t) => t.name)).size).toBe(m.tools.length);
    for (const item of m.tools) {
      const template = item.tool_call_template;
      expect(template.url.startsWith(`${ORIGIN}/api/`)).toBe(true);
      const properties = item.inputs.properties ?? {};
      const params = [...template.url.matchAll(/\{(\w+)\}/g)].map((x) => x[1]);
      for (const param of params) {
        expect(
          properties[param as string],
          `${item.name}: {${param}}`,
        ).toBeDefined();
        expect(item.inputs.required).toContain(param);
      }
      if (template.body_field) {
        expect(properties[template.body_field], item.name).toBeDefined();
      }
    }
  });

  it('cada herramienta de administración exige el permiso que dice la tabla, y el agente lo tiene', async () => {
    const m = await manual();
    const agentPermissions: readonly string[] = ROLE_PERMISSIONS.agent;
    for (const item of m.tools) {
      const { url, http_method: method } = item.tool_call_template;
      const permission = item.tags.find((tag) => tag.includes(':'));
      if (permission) expect(agentPermissions).toContain(permission);
      if (url.includes('/admin/')) {
        const path = new URL(url).pathname;
        expect(permissionForAdminRoute(method, path), item.name).toBe(
          permission,
        );
      }
    }
  });

  it('solo login va sin token', async () => {
    const m = await manual();
    const open = m.tools.filter((t) => !t.tool_call_template.auth);
    expect(open.map((t) => t.name)).toEqual(['login']);
  });

  it('no anuncia nada que el agente no pueda hacer: ni presentaciones, ni accesos, ni archivar', async () => {
    const m = await manual();
    for (const item of m.tools) {
      const { url, http_method: method } = item.tool_call_template;
      expect(url).not.toMatch(/reviewers|space|\/admin\/themes|files/);
      expect(url).not.toMatch(/decks\/.*publish/);
      // Eventos: crear, editar, invitar desde otro, agregar personas (solo escribe) y asociar o quitar materiales; ni borrar el evento ni personas.
      expect(url).not.toMatch(/attendees|guests|editors/);
      if (url.includes('/admin/events')) {
        expect(url).toMatch(
          /\/admin\/events(\/\{id\}(\/invite|\/people|\/materials(\/\{kind\}\/\{itemId\})?)?)?$/,
        );
        expect(method === 'DELETE').toBe(url.endsWith('/{itemId}'));
      } else if (url.includes('/admin/')) {
        expect(url).toMatch(
          /\/draft$|\/publish$|\/images\/upload$|\/import-markdown$/,
        );
        expect(['GET', 'PUT', 'POST']).toContain(method);
        if (url.endsWith('/publish')) expect(method).toBe('POST');
      }
    }
  });
});

describe('manual UTCP: un agente que lo sigue', () => {
  let agent: TestReviewer;
  let ana: TestReviewer;
  let m: UtcpManual;
  let token: string;

  beforeEach(async () => {
    await resetDatabase();
    agent = await createReviewer('Claude', { isAgent: true });
    ana = await createReviewer('Ana', { municipality: 'Zona A' });
    m = await manual();
    const response = await call(find(m, 'login'), {
      login: { pin: agent.pin, deviceId: DEVICE_A },
    });
    expect(response.status).toBe(200);
    token = ((await response.json()) as { token: string }).token;
  });

  it('crea una tarea para otra persona y la encuentra', async () => {
    const people = await call(find(m, 'list_people'), {}, token);
    expect(
      ((await people.json()) as { id: string }[]).map((p) => p.id),
    ).toContain(ana.id);

    const created = await call(
      find(m, 'create_task'),
      {
        task: {
          title: 'Escribir a la persona',
          dueDate: '2026-12-01',
          assigneeId: ana.id,
        },
      },
      token,
    );
    expect(created.status).toBe(201);
    const task = (await created.json()) as Task;
    expect(task.assigneeId).toBe(ana.id);

    const all = await call(find(m, 'list_tasks'), { scope: 'all' }, token);
    expect(((await all.json()) as Task[]).map((t) => t.id)).toContain(task.id);

    const update = (changes: object) =>
      call(find(m, 'update_task'), { id: task.id, changes }, token);
    expect((await update({ dueDate: '2026-12-15' })).status).toBeLessThan(300);
    // Marcarla hecha es de quien la tiene (Ana), no de quien la creó.
    expect((await update({ done: true })).status).toBe(403);
  });

  it('el manual anuncia etiqueta y estado, y el equipo como alcance', async () => {
    const fields = (name: string, key: string) => {
      const input = find(m, name).inputs.properties?.[key];
      return Object.keys(input?.properties ?? {});
    };
    expect(fields('create_task', 'task')).toEqual(
      expect.arrayContaining(['labelIds', 'status']),
    );
    expect(fields('update_task', 'changes')).toEqual(
      expect.arrayContaining(['labelIds', 'status', 'expectedVersion']),
    );
    const listTasks = find(m, 'list_tasks').inputs.properties ?? {};
    expect(listTasks.scope?.enum).toEqual(['mine', 'team', 'all']);
    expect(Object.keys(listTasks)).toEqual(
      expect.arrayContaining(['label', 'status']),
    );
    expect(find(m, 'list_labels').tool_call_template.http_method).toBe('GET');
    for (const name of ['list_documents', 'list_decks']) {
      expect(Object.keys(find(m, name).inputs.properties ?? {})).toContain(
        'label',
      );
    }
  });

  it('elige una etiqueta, cambia el estado y filtra, sin poder crear etiquetas', async () => {
    const admin = await createReviewer('Admin', { isAdmin: true });
    const adminToken = await tokenFor(admin);
    const made = await authed(adminToken, '/admin/labels', {
      method: 'POST',
      body: JSON.stringify({ name: 'Línea uno' }),
    });
    const madeLabel = (await made.json()) as { id: string; name: string };
    const label = { id: madeLabel.id, name: madeLabel.name };

    // El agente ve la lista, pero crear etiquetas es de admins.
    const labels = await call(find(m, 'list_labels'), {}, token);
    expect(await labels.json()).toEqual([
      { ...label, groupId: null, description: null, icon: null, color: null },
    ]);
    const forbidden = await authed(token, '/admin/labels', {
      method: 'POST',
      body: JSON.stringify({ name: 'Otra' }),
    });
    expect(forbidden.status).toBe(403);

    const created = await call(
      find(m, 'create_task'),
      {
        task: {
          title: 'Con etiqueta',
          dueDate: '2026-12-01',
          labelIds: [label.id],
          status: 'doing',
        },
      },
      token,
    );
    expect(created.status).toBe(201);
    const task = (await created.json()) as Task;
    expect(task).toMatchObject({ status: 'doing', labels: [label] });

    // Una tarea de otra persona: el agente la ve con scope team pero no con el alcance por omisión.
    const other = await createReviewer('Otra persona');
    await authed(await tokenFor(other), '/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: 'Ajena', dueDate: '2026-12-01' }),
    });
    const titles = async (args: Record<string, unknown>) =>
      (
        (await (
          await call(find(m, 'list_tasks'), args, token)
        ).json()) as Task[]
      )
        .map((item) => item.title)
        .sort();
    expect(await titles({})).toEqual(['Con etiqueta']);
    expect(await titles({ scope: 'team' })).toEqual(['Ajena', 'Con etiqueta']);
    expect(await titles({ scope: 'team', label: label.id })).toEqual([
      'Con etiqueta',
    ]);
    expect(await titles({ status: 'doing' })).toEqual(['Con etiqueta']);
    expect(await titles({ status: 'done' })).toEqual([]);

    const update = (changes: object) =>
      call(find(m, 'update_task'), { id: task.id, changes }, token);
    const done = await update({ status: 'done' });
    expect(done.status).toBe(200);
    expect(await done.json()).toMatchObject({ status: 'done' });
    const cleared = await update({ labelIds: [] });
    expect(((await cleared.json()) as Task).labels).toEqual([]);
  });

  it('crea varias tareas de una vez, o ninguna si una falla', async () => {
    const create = (tasks: object[]) =>
      call(find(m, 'create_tasks'), { batch: { tasks } }, token);
    const ok = await create([
      { title: 'Una', dueDate: '2026-12-01', assigneeId: ana.id },
      { title: 'Dos', dueDate: '2026-12-02' },
    ]);
    expect(ok.status).toBe(201);
    const created = (await ok.json()) as Task[];
    expect(created.map((t) => t.title)).toEqual(['Una', 'Dos']);
    expect(created.map((t) => t.assigneeId)).toEqual([ana.id, agent.id]);

    const bad = await create([
      { title: 'Buena', dueDate: '2026-12-01' },
      { title: 'Mala', dueDate: '2026-12-01', documentId: 'no-existe' },
    ]);
    expect(bad.status).toBe(400);
    const all = await call(find(m, 'list_tasks'), { scope: 'all' }, token);
    expect(((await all.json()) as Task[]).map((t) => t.title).sort()).toEqual([
      'Dos',
      'Una',
    ]);
  });

  it('lee documentos, guarda un borrador, lo publica y cuelga tareas de él', async () => {
    const admin = await createReviewer('Admin', { isAdmin: true });
    const adminToken = await tokenFor(admin);
    await authed(adminToken, '/admin/documents/guia', {
      method: 'PUT',
      body: JSON.stringify(sampleDocument('guia')),
    });

    const list = await call(find(m, 'list_documents'), {}, token);
    expect(
      ((await list.json()) as { id: string }[]).map((d) => d.id),
    ).toContain('guia');
    const read = await call(
      find(m, 'read_document'),
      { documentId: 'guia' },
      token,
    );
    expect(read.status).toBe(200);

    expect(
      (
        await call(
          find(m, 'get_document_draft'),
          { documentId: 'nuevo' },
          token,
        )
      ).status,
    ).toBe(404);
    const saved = await call(
      find(m, 'save_document_draft'),
      {
        documentId: 'nuevo',
        draft: { content: sampleDocument('nuevo'), expectedRevision: 0 },
      },
      token,
    );
    expect(saved.status).toBe(200);
    expect(
      (
        await call(
          find(m, 'get_document_draft'),
          { documentId: 'nuevo' },
          token,
        )
      ).status,
    ).toBe(200);

    const published = await call(
      find(m, 'publish_document'),
      { documentId: 'nuevo', publish: { expectedRevision: 1 } },
      token,
    );
    expect(published.status).toBe(201);

    // Un Markdown se convierte en el servidor y queda como borrador.
    const imported = await call(
      find(m, 'import_markdown'),
      {
        import: {
          markdown:
            '# Guía de prueba\n\nIntro.\n\n## Paso uno\n\nTexto ![mapa](/api/images/0a1b2c3d-4e5f) y ![fuera](https://x.co/a.png).',
        },
      },
      token,
    );
    expect(imported.status).toBe(200);
    expect(await imported.json()).toMatchObject({
      documentId: 'guia-de-prueba',
      revision: 1,
      warnings: expect.any(Array),
    });
    const importedDraft = (await (
      await call(
        find(m, 'get_document_draft'),
        { documentId: 'guia-de-prueba' },
        token,
      )
    ).json()) as { content: { title: string; sections: { html: string }[] } };
    expect(importedDraft.content.title).toBe('Guía de prueba');
    const html = importedDraft.content.sections.map((x) => x.html).join('');
    expect(html).toContain('<img src="/api/images/0a1b2c3d-4e5f"');
    expect(html).not.toContain('x.co');
    // Sin la revisión del borrador, un segundo import choca.
    const again = await call(
      find(m, 'import_markdown'),
      {
        import: {
          markdown: '# Otra\n\n## A\n\nx',
          documentId: 'guia-de-prueba',
        },
      },
      token,
    );
    expect(again.status).toBe(409);
    expect(
      (
        await call(
          find(m, 'import_markdown'),
          { import: { markdown: '   ' } },
          token,
        )
      ).status,
    ).toBe(400);

    // El tipo y los datos de personas viajan en el contenido y salen en la lista.
    await call(
      find(m, 'save_document_draft'),
      {
        documentId: 'acta-1',
        draft: {
          content: {
            ...sampleDocument('acta-1'),
            type: 'minutes',
            attendees: 'Ana, Luis',
          },
          expectedRevision: 0,
        },
      },
      token,
    );
    await call(
      find(m, 'publish_document'),
      { documentId: 'acta-1', publish: { expectedRevision: 1 } },
      token,
    );
    const typed = (await (
      await call(find(m, 'list_documents'), {}, token)
    ).json()) as { id: string; type: string; attendees: string }[];
    expect(typed.find((d) => d.id === 'acta-1')).toMatchObject({
      type: 'minutes',
      attendees: 'Ana, Luis',
    });

    // Con el documento publicado, las tareas pueden colgar de él desde el inicio...
    const created = await call(
      find(m, 'create_task'),
      {
        task: {
          title: 'Revisar la guía',
          dueDate: '2026-12-01',
          documentId: 'nuevo',
        },
      },
      token,
    );
    expect(created.status).toBe(201);
    // ...o crearse sin documento y asociarse después.
    const loose = (await (
      await call(
        find(m, 'create_task'),
        { task: { title: 'Suelta', dueDate: '2026-12-01' } },
        token,
      )
    ).json()) as Task;
    expect(loose.documentId).toBeNull();
    const linked = await call(
      find(m, 'update_task'),
      { id: loose.id, changes: { documentId: 'nuevo' } },
      token,
    );
    expect(((await linked.json()) as Task).documentId).toBe('nuevo');
  });

  it('lee presentaciones y guarda el borrador de una existente, pero no la publica', async () => {
    const admin = await createReviewer('Admin', { isAdmin: true });
    const adminToken = await tokenFor(admin);
    await authed(adminToken, '/admin/themes/neutral', {
      method: 'PUT',
      body: JSON.stringify(neutralTheme),
    });
    const deck = {
      version: 1,
      id: 'charla',
      title: 'Charla',
      lang: 'es',
      theme: 'neutral',
      slides: [{ kind: 'content', body: [] }],
    };
    await authed(adminToken, '/admin/decks/charla', {
      method: 'PUT',
      body: JSON.stringify(deck),
    });

    const list = await call(find(m, 'list_decks'), {}, token);
    expect(((await list.json()) as { id: string }[]).map((d) => d.id)).toEqual([
      'charla',
    ]);
    expect(
      (await call(find(m, 'read_deck'), { deckId: 'charla' }, token)).status,
    ).toBe(200);
    expect((await call(find(m, 'list_themes'), {}, token)).status).toBe(200);

    expect(
      (await call(find(m, 'get_deck_draft'), { deckId: 'charla' }, token))
        .status,
    ).toBe(404);
    const saved = await call(
      find(m, 'save_deck_draft'),
      {
        deckId: 'charla',
        draft: {
          content: { ...deck, title: 'Charla v2' },
          expectedRevision: 0,
        },
      },
      token,
    );
    expect(saved.status).toBe(200);
    const draft = await call(
      find(m, 'get_deck_draft'),
      { deckId: 'charla' },
      token,
    );
    expect(
      ((await draft.json()) as { content: { title: string } }).content.title,
    ).toBe('Charla v2');

    // Un deck que no existe no se crea por aquí.
    const missing = await call(
      find(m, 'save_deck_draft'),
      {
        deckId: 'otro',
        draft: { content: { ...deck, id: 'otro' }, expectedRevision: 0 },
      },
      token,
    );
    expect(missing.status).toBe(404);

    const publish = await SELF.fetch(
      `${ORIGIN}/api/admin/decks/charla/publish`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    expect(publish.status).toBe(403);
  });

  it('sin token, las herramientas con auth responden 401', async () => {
    expect((await call(find(m, 'list_tasks'), {})).status).toBe(401);
  });
});

describe('manual: eventos', () => {
  beforeEach(resetDatabase);

  it('el agente crea, edita, lista e invita desde otro, sin ver a nadie', async () => {
    const agent = await createReviewer('Claude', { isAgent: true });
    const token = await tokenFor(agent, DEVICE_A);
    const tools = await manual();
    const create = async (name: string) => {
      const response = await call(
        find(tools, 'create_event'),
        { event: { name, date: '2027-01-05', link: 'meet.example.com/x' } },
        token,
      );
      expect(response.status).toBe(201);
      return ((await response.json()) as { id: string }).id;
    };
    const first = await create('Primera');
    const second = await create('Segunda');

    const updated = await call(
      find(tools, 'update_event'),
      { id: second, event: { time: '18:30' } },
      token,
    );
    expect(updated.status).toBe(200);
    const body = await updated.json();
    expect(body).toMatchObject({
      name: 'Segunda',
      time: '18:30',
      link: 'https://meet.example.com/x',
    });
    expect(body).not.toHaveProperty('guests');

    const invited = await call(
      find(tools, 'invite_from_event'),
      { id: second, invite: { fromEventId: first } },
      token,
    );
    expect(invited.status).toBe(200);
    expect(await invited.json()).not.toHaveProperty('guests');

    const listed = await call(find(tools, 'list_events'), {}, token);
    expect((await listed.json()) as unknown[]).toHaveLength(2);
    const detail = await authed(token, `/events/${second}`);
    expect(detail.status).toBe(404);
  });

  describe('agregar personas', () => {
    const people = [
      {
        name: 'Rosa Prueba',
        phone: '3001112233',
        neighborhood: 'Centro',
        municipality: 'Pueblo',
      },
      {
        name: 'Luis Prueba',
        phone: '3004445566',
        neighborhood: 'Vereda Dos',
        municipality: 'Pueblo',
      },
    ];

    async function setup() {
      const agent = await createReviewer('Claude', { isAgent: true });
      const admin = await createReviewer('Admin', { isAdmin: true });
      const token = await tokenFor(agent, DEVICE_A);
      const adminToken = await tokenFor(admin, DEVICE_B);
      const tools = await manual();
      const created = await call(
        find(tools, 'create_event'),
        {
          event: {
            name: 'Reunión',
            date: '2027-01-05',
            link: 'meet.example.com/x',
          },
        },
        token,
      );
      const id = ((await created.json()) as { id: string }).id;
      const add = (
        list: unknown[],
        consent: unknown = true,
        eventId = id,
        as = token,
      ) =>
        call(
          find(tools, 'add_people_to_event'),
          { id: eventId, guests: { people: list, consent } },
          as,
        );
      const guests = async () =>
        (
          (await (await authed(adminToken, `/events/${id}`)).json()) as {
            guests: { name: string }[];
          }
        ).guests;
      return { id, token, adminToken, add, guests, tools };
    }

    it('agrega en lote, responde solo con conteos y un admin ve a las personas', async () => {
      const { add, guests } = await setup();
      const response = await add(people);
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({ added: 2, skipped: 0 });
      expect(JSON.stringify(body)).not.toContain('Rosa');
      expect((await guests()).map((g) => g.name).sort()).toEqual([
        'Luis Prueba',
        'Rosa Prueba',
      ]);
    });

    it('repetir no duplica ni cuenta otra vez, y el teléfono ya guardado se reutiliza', async () => {
      const { add, guests } = await setup();
      await add(people);
      expect(await (await add(people)).json()).toEqual({
        added: 0,
        skipped: 2,
      });
      // Mismo teléfono con otro nombre: es la persona ya guardada, no una nueva.
      expect(
        await (await add([{ ...people[0], name: 'Otro nombre' }])).json(),
      ).toEqual({ added: 0, skipped: 1 });
      expect(await guests()).toHaveLength(2);
      const stored = await env.DB.prepare(
        'SELECT COUNT(*) AS n FROM people',
      ).first<{ n: number }>();
      expect(stored?.n).toBe(2);
    });

    it('sin autorización de datos o con datos mal puestos no guarda a nadie', async () => {
      const { add, guests } = await setup();
      expect((await add(people, false)).status).toBe(400);
      expect((await add(people, 'sí')).status).toBe(400);
      expect((await add([people[0], { name: 'Sin teléfono' }])).status).toBe(
        400,
      );
      expect((await add([])).status).toBe(400);
      expect(
        (await add(Array.from({ length: 51 }, () => people[0]))).status,
      ).toBe(400);
      expect(await guests()).toEqual([]);
      expect(
        (
          await env.DB.prepare('SELECT COUNT(*) AS n FROM people').first<{
            n: number;
          }>()
        )?.n,
      ).toBe(0);
    });

    it('el agente solo agrega a eventos que puede editar; la autorización queda a su nombre', async () => {
      const { id, add, adminToken } = await setup();
      const other = await authed(adminToken, '/admin/events', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Ajeno',
          date: '2027-02-01',
          place: 'Sede',
        }),
      });
      const otherId = ((await other.json()) as { id: string }).id;
      expect((await add(people, true, otherId)).status).toBe(404);
      expect((await add(people, true, 'no-existe')).status).toBe(404);
      await add(people);
      const consent = await env.DB.prepare(
        'SELECT r.name AS recorder FROM person_consents c JOIN reviewers r ON r.id = c.recorded_by',
      ).first<{ recorder: string }>();
      expect(consent?.recorder).toBe('Claude');
      const audit = await env.DB.prepare(
        "SELECT to_value FROM audit_events WHERE entity_id = ? AND field = 'people_added'",
      )
        .bind(id)
        .first<{ to_value: string }>();
      expect(audit?.to_value).toBe('2');
    });

    it('quien no es admin ni agente no la usa, y no hay sesión, tampoco', async () => {
      const { id, tools } = await setup();
      const member = await tokenFor(await createReviewer('Persona'), DEVICE_C);
      const response = await call(
        find(tools, 'add_people_to_event'),
        { id, guests: { people, consent: true } },
        member,
      );
      expect(response.status).toBe(403);
      const anonymous = await call(find(tools, 'add_people_to_event'), {
        id,
        guests: { people, consent: true },
      });
      expect(anonymous.status).toBe(401);
    });
  });
});
