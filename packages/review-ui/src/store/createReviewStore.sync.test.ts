// @vitest-environment happy-dom

import type { Task } from '@colaboradocs/review-core';
import { createMemorySnapshotStore } from '@enrique/offline-kit/cache';
import {
  createMemoryOutboxStore,
  type OutboxStore,
} from '@enrique/offline-kit/outbox';
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReviewStore } from './createReviewStore';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SESSION = JSON.stringify({
  token: 'token',
  reviewer: {
    id: 'ana',
    name: 'Ana',
    isAdmin: false,
    isAgent: false,
    municipality: 'Cali',
  },
});

function memoryStorage(initial: Record<string, string>): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  };
}

const TASK = {
  id: 't1',
  title: 'Hacer algo',
  status: 'todo',
  doneAt: null,
  version: 3,
  assigneeId: 'ana',
} as Task;

type Call = {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | undefined;
};

/** Un servidor de mentira: `online` decide si responde o si la red falla; `handle` arma cada respuesta. */
function server(
  handle: (call: Call) => Response = () => new Response('{}', { status: 200 }),
) {
  const calls: Call[] = [];
  // Todo intento de escritura, también el que no llegó (la red falló): sirve para ver qué clave llevaba.
  const attempts: Call[] = [];
  const state = { online: true };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const call: Call = {
        method: init.method ?? 'GET',
        path: url,
        headers: init.headers as Record<string, string>,
        body:
          typeof init.body === 'string'
            ? (JSON.parse(init.body) as Record<string, unknown>)
            : undefined,
      };
      if (call.method !== 'GET') attempts.push(call);
      if (!state.online) throw new TypeError('offline');
      calls.push(call);
      if (call.method === 'GET' && url.startsWith('/api/tasks')) {
        return new Response(JSON.stringify([TASK]), { status: 200 });
      }
      return handle(call);
    }),
  );
  return { calls, attempts, state };
}

function setup(
  documentId: string | null | (() => string | null) = null,
  outbox?: OutboxStore,
) {
  const notify = vi.fn();
  const outboxStore = outbox ?? createMemoryOutboxStore();
  const dispose: { run: () => void } = { run: () => undefined };
  const storage = memoryStorage({ 'review:session': SESSION });
  const store = createRoot((run) => {
    dispose.run = run;
    return createReviewStore({
      documentId:
        typeof documentId === 'function' ? documentId : () => documentId,
      storage,
      snapshots: createMemorySnapshotStore(),
      outbox: outboxStore,
      notify,
    });
  });
  return { store, notify, outboxStore, dispose };
}

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET');

describe('escribir sin red: tareas', () => {
  it('con red, el cambio va directo con su clave y sin versión, y no pasa por la cola', async () => {
    const { calls } = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    const outcome = await store.tasks.setDone('t1', true);
    expect(outcome).toEqual({ ok: true });
    const [patch] = writes(calls);
    expect(patch).toMatchObject({ method: 'PATCH', path: '/api/tasks/t1' });
    expect(patch?.headers['Idempotency-Key']).toEqual(expect.any(String));
    expect(patch?.body).toEqual({ done: true });
    expect(store.sync.entries()).toEqual([]);
    dispose.run();
  });

  it('sin red, queda en la cola, se ve ya puesto y se marca pendiente', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    const outcome = await store.tasks.setDone('t1', true);
    expect(outcome).toEqual({ ok: true, queued: true });
    expect(store.tasks.tasks()?.[0]).toMatchObject({ status: 'done' });
    expect(store.tasks.isPending('t1')).toBe(true);
    expect(store.sync.waiting()).toHaveLength(1);
    dispose.run();
  });

  it('el navegador sin red ni lo intenta', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    const before = net.calls.length;
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await store.tasks.setDone('t1', true)).toEqual({
      ok: true,
      queued: true,
    });
    expect(net.calls.length).toBe(before);
    expect(store.sync.waiting()).toHaveLength(1);
    dispose.run();
  });

  it('al volver la red se envía con la versión que se vio y la misma clave, y se recarga la lista', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    await store.tasks.setDone('t1', true);
    const [entry] = store.sync.waiting();

    net.state.online = true;
    await store.sync.flush();
    const [patch] = writes(net.calls);
    expect(patch?.body).toEqual({ done: true, expectedVersion: 3 });
    expect(patch?.headers['Idempotency-Key']).toBe(entry?.id);
    expect(store.sync.entries()).toEqual([]);
    expect(store.tasks.isPending('t1')).toBe(false);
    dispose.run();
  });

  it('los cambios seguidos sobre la misma tarea se envían en orden y solo el primero lleva la versión', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    await store.tasks.patch('t1', { title: 'Uno' });
    await store.tasks.patch('t1', { title: 'Dos' });
    expect(store.tasks.tasks()?.[0]?.title).toBe('Dos');

    net.state.online = true;
    await store.sync.flush();
    expect(writes(net.calls).map((call) => call.body)).toEqual([
      { title: 'Uno', expectedVersion: 3 },
      { title: 'Dos' },
    ]);
    dispose.run();
  });

  it('con un cambio esperando, el siguiente no se adelanta aunque haya red', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    await store.tasks.patch('t1', { title: 'Uno' });
    net.state.online = true;
    const outcome = await store.tasks.patch('t1', { title: 'Dos' });
    expect(outcome).toMatchObject({ ok: true, queued: true });
    dispose.run();
  });

  it('asignar o cambiar etiquetas necesita al servidor: sin red falla y no queda en la cola', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    const outcome = await store.tasks.patch('t1', { assigneeId: 'luis' });
    expect(outcome.ok).toBe(false);
    expect(store.sync.entries()).toEqual([]);
    dispose.run();
  });

  it('un 409 al enviar deja el cambio en conflicto, con la tarea vigente, y la lista muestra la del servidor', async () => {
    const net = server((call) =>
      call.method === 'PATCH'
        ? new Response(
            JSON.stringify({
              error: 'conflict',
              current: { ...TASK, version: 5 },
            }),
            { status: 409 },
          )
        : new Response('{}'),
    );
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    await store.tasks.setDone('t1', true);
    net.state.online = true;
    await store.sync.flush();
    const [stuck] = store.sync.stuck();
    expect(stuck).toMatchObject({ status: 'conflict' });
    expect(stuck?.detail).toMatchObject({ version: 5 });
    expect(store.tasks.tasks()?.[0]).toMatchObject({ status: 'todo' });
    dispose.run();
  });

  it('una respuesta sin red recuerda a qué comentario responde, al verla y al enviarla', async () => {
    const net = server();
    const { store, dispose } = setup();
    net.state.online = false;
    await store.tasks.addComment('t1', 'Respuesta', 'c1');
    expect(store.tasks.pendingComments('t1')).toMatchObject([
      { text: 'Respuesta', parentId: 'c1' },
    ]);
    net.state.online = true;
    await store.sync.flush();
    const [post] = writes(net.calls);
    expect(post).toMatchObject({
      path: '/api/tasks/t1/comments',
      body: { text: 'Respuesta', parentId: 'c1' },
    });
    dispose.run();
  });

  it('un comentario de tarea sin red queda pendiente y se envía con su clave al volver', async () => {
    const net = server();
    const { store, dispose } = setup();
    net.state.online = false;
    const outcome = await store.tasks.addComment('t1', 'Hola');
    expect(outcome).toEqual({ ok: true, queued: true });
    expect(store.tasks.pendingComments('t1')).toEqual([
      {
        id: expect.any(String),
        text: 'Hola',
        parentId: null,
        createdAt: expect.any(String),
      },
    ]);
    expect(store.tasks.pendingComments('otra')).toEqual([]);

    net.state.online = true;
    await store.sync.flush();
    const [post] = writes(net.calls);
    expect(post).toMatchObject({
      method: 'POST',
      path: '/api/tasks/t1/comments',
      body: { text: 'Hola' },
    });
    expect(store.tasks.pendingComments('t1')).toEqual([]);
    dispose.run();
  });
});

describe('escribir sin red: claves y orden', () => {
  it('lo que no llegó se guarda con la misma clave con que se intentó, para no repetirse si sí llegó', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    await store.tasks.setDone('t1', true);
    const [entry] = store.sync.waiting();
    expect(net.attempts[0]?.headers['Idempotency-Key']).toBe(entry?.id);

    await store.tasks.addComment('t1', 'Hola');
    const comment = store.sync.waiting().find((e) => e.kind === 'task.comment');
    expect(net.attempts.at(-1)?.headers['Idempotency-Key']).toBe(comment?.id);
    dispose.run();
  });

  it('un comentario de tarea con red va directo con su clave', async () => {
    const net = server((call) =>
      call.method === 'POST'
        ? new Response(JSON.stringify({ id: 'c1' }), { status: 201 })
        : new Response('{}'),
    );
    const { store, dispose } = setup();
    expect(await store.tasks.addComment('t1', 'Hola')).toMatchObject({
      ok: true,
      comment: { id: 'c1' },
    });
    expect(net.calls[0]?.headers['Idempotency-Key']).toEqual(
      expect.any(String),
    );
    expect(store.sync.entries()).toEqual([]);
    dispose.run();
  });

  it('con un comentario esperando, el siguiente no se adelanta aunque ya haya red', async () => {
    const net = server();
    const { store, dispose } = setup();
    net.state.online = false;
    await store.tasks.addComment('t1', 'Uno');
    net.state.online = true;
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const second = await store.tasks.addComment('t1', 'Dos');
    expect(second).toEqual({ ok: true, queued: true });
    vi.restoreAllMocks();
    await store.sync.flush();
    expect(
      writes(net.calls).map((call) => (call.body as { text: string }).text),
    ).toEqual(['Uno', 'Dos']);
    dispose.run();
  });

  it('un comentario con red sobre una tarea con otro comentario pendiente se encola detrás', async () => {
    const net = server();
    const { store, dispose } = setup();
    net.state.online = false;
    await store.tasks.addComment('t1', 'Uno');
    net.state.online = true;
    expect(await store.tasks.addComment('t1', 'Dos')).toEqual({
      ok: true,
      queued: true,
    });
    await store.sync.flush();
    // El segundo no salió por su cuenta: lo envió la cola, después del primero.
    expect(
      writes(net.calls).map((call) => (call.body as { text: string }).text),
    ).toEqual(['Uno', 'Dos']);
    dispose.run();
  });

  it('la versión se toma de cualquier lista donde esté la tarea (p. ej. la del equipo)', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.loadTeam();
    net.state.online = false;
    await store.tasks.patch('t1', { title: 'Otro' });
    net.state.online = true;
    await store.sync.flush();
    expect(writes(net.calls)[0]?.body).toEqual({
      title: 'Otro',
      expectedVersion: 3,
    });
    dispose.run();
  });
});

describe('escribir sin red: documento', () => {
  it('un OK sin red queda en la cola, se ve puesto y se envía al documento al volver', async () => {
    const net = server((call) =>
      call.path === '/api/documents/d1/review'
        ? new Response(
            JSON.stringify({
              me: {
                id: 'ana',
                name: 'Ana',
                isAdmin: false,
                isAgent: false,
                municipality: 'Cali',
              },
              comments: [],
              approvals: [],
              reviewers: {},
            }),
          )
        : new Response(null, { status: 204 }),
    );
    const { store, dispose } = setup('d1');
    await store.refresh();
    expect(store.snapshot()?.approvals).toEqual([]);

    net.state.online = false;
    await store.toggleApproval('b-1');
    expect(store.snapshot()?.approvals.map((a) => a.blockId)).toEqual(['b-1']);

    net.state.online = true;
    await store.sync.flush();
    expect(writes(net.calls)[0]).toMatchObject({
      method: 'PUT',
      path: '/api/documents/d1/approvals/b-1',
    });
    dispose.run();
  });

  it('un comentario de bloque sin red se ve puesto como de quien entró', async () => {
    const net = server((call) =>
      call.path === '/api/documents/d1/review'
        ? new Response(
            JSON.stringify({
              me: {
                id: 'ana',
                name: 'Ana',
                isAdmin: false,
                isAgent: false,
                municipality: 'Cali',
              },
              comments: [],
              approvals: [],
              reviewers: {},
            }),
          )
        : new Response('{}', { status: 201 }),
    );
    const { store, dispose } = setup('d1');
    await store.refresh();
    net.state.online = false;
    const saved = await store.addComment({
      blockId: 'b-1',
      parentId: null,
      text: 'Ojo',
      blockExcerpt: 'Hola',
    });
    expect(saved).toBe(true);
    expect(store.snapshot()?.comments).toMatchObject([
      { text: 'Ojo', authorId: 'ana', blockId: 'b-1' },
    ]);
    dispose.run();
  });
});

const REVIEW = JSON.stringify({
  me: {
    id: 'ana',
    name: 'Ana',
    isAdmin: false,
    isAgent: false,
    municipality: 'Cali',
  },
  comments: [],
  approvals: [],
  reviewers: {},
});

/** Un servidor de documento: la revisión de d1 y lo demás aceptado. */
const documentServer = (call: Call) => {
  if (call.path === '/api/documents/d1/review') return new Response(REVIEW);
  if (call.path === '/api/documents') {
    return new Response(
      JSON.stringify([{ id: 'd1', title: 'Plan de medios' }]),
    );
  }
  return new Response(null, { status: 204 });
};

describe('lo que envía la cola y cuándo', () => {
  it('tras enviar un cambio de tarea se vuelve a pedir la lista', async () => {
    const net = server();
    const { store, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    await store.tasks.setDone('t1', true);
    net.state.online = true;
    const reads = () => net.calls.filter((c) => c.method === 'GET').length;
    const before = reads();
    await store.sync.flush();
    await vi.waitFor(() => expect(reads()).toBeGreaterThan(before));
    dispose.run();
  });

  it('tras enviar un OK se vuelve a pedir el documento; el de otro documento no lo toca', async () => {
    const net = server(documentServer);
    const { store, dispose } = setup('d1');
    await store.refresh();
    net.state.online = false;
    await store.toggleApproval('b-1');
    net.state.online = true;
    const reads = () =>
      net.calls.filter((c) => c.path === '/api/documents/d1/review').length;
    const before = reads();
    await store.sync.flush();
    await vi.waitFor(() => expect(reads()).toBeGreaterThan(before));
    dispose.run();
  });

  it('lo que quedó guardado de antes se envía al abrir la app', async () => {
    const net = server();
    const first = setup();
    net.state.online = false;
    await first.store.tasks.addComment('t1', 'Guardado');
    first.dispose.run();

    net.state.online = true;
    const second = setup(null, first.outboxStore);
    await vi.waitFor(() => expect(writes(net.calls)).toHaveLength(1));
    expect(writes(net.calls)[0]?.body).toEqual({ text: 'Guardado' });
    second.dispose.run();
  });

  it('al ingresar con el PIN se envía lo que esperaba (venció la sesión)', async () => {
    const net = server((call) =>
      call.path === '/api/login'
        ? new Response(JSON.stringify(JSON.parse(SESSION)), { status: 200 })
        : new Response('{}'),
    );
    const first = setup();
    net.state.online = false;
    await first.store.tasks.addComment('t1', 'Guardado');
    first.dispose.run();
    net.state.online = true;

    const notify = vi.fn();
    const dispose: { run: () => void } = { run: () => undefined };
    const store = createRoot((run) => {
      dispose.run = run;
      return createReviewStore({
        documentId: () => null,
        storage: memoryStorage({}),
        snapshots: createMemorySnapshotStore(),
        outbox: first.outboxStore,
        notify,
      });
    });
    expect(net.calls).toHaveLength(0);
    await store.login('1234');
    await vi.waitFor(() =>
      expect(
        writes(net.calls)
          .map((c) => c.path)
          .filter((path) => path !== '/api/login'),
      ).toEqual(['/api/tasks/t1/comments']),
    );
    dispose.run();
  });

  it('un comentario de bloque lleva su clave, directo o por la cola', async () => {
    const net = server(documentServer);
    const { store, dispose } = setup('d1');
    await store.refresh();
    const comment = {
      blockId: 'b-1',
      parentId: null,
      text: 'Ojo',
      blockExcerpt: 'Hola',
    };
    await store.addComment(comment);
    expect(net.calls.at(-2)?.headers['Idempotency-Key']).toEqual(
      expect.any(String),
    );

    net.state.online = false;
    const before = net.attempts.length;
    await store.addComment(comment);
    const [entry] = store.sync.waiting();
    // El primer intento es el directo: lleva la clave con que quedó guardado.
    expect(net.attempts[before]?.headers['Idempotency-Key']).toBe(entry?.id);
    dispose.run();
  });

  it('sin documento abierto no se comenta ni se pide nada', async () => {
    const net = server();
    const { store, dispose } = setup(null);
    expect(
      await store.addComment({
        blockId: 'b-1',
        parentId: null,
        text: 'Ojo',
        blockExcerpt: '',
      }),
    ).toBe(false);
    expect(net.attempts).toEqual([]);
    expect(store.sync.entries()).toEqual([]);
    dispose.run();
  });

  it('lo que se envía de otro documento no recarga el que se mira', async () => {
    const net = server(documentServer);
    let open = 'd1';
    const { store, dispose } = setup(() => open);
    await store.refresh();
    net.state.online = false;
    await store.toggleApproval('b-1');
    net.state.online = true;
    open = 'd2';
    const reads = () =>
      net.calls.filter((c) => c.path.endsWith('/review')).length;
    const before = reads();
    await store.sync.flush();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(writes(net.calls)).toHaveLength(1);
    expect(reads()).toBe(before);
    dispose.run();
  });

  it('si la sesión venció, al volver a ingresar en la misma pantalla se envía lo que esperaba', async () => {
    const net = server((call) =>
      call.path === '/api/login'
        ? new Response(JSON.stringify(JSON.parse(SESSION)), { status: 200 })
        : new Response('{}'),
    );
    const { store, outboxStore, dispose } = setup();
    await store.tasks.load();
    net.state.online = false;
    await store.tasks.addComment('t1', 'Guardado');
    net.state.online = true;
    // Vence la sesión: la cola se queda guardada, pero sin persona no se envía.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response('{"error":"unauthorized"}', { status: 401 }),
      ),
    );
    await store.tasks.load();
    expect(store.session()).toBeNull();
    expect(await outboxStore.list()).toHaveLength(1);

    const again = server((call) =>
      call.path === '/api/login'
        ? new Response(JSON.stringify(JSON.parse(SESSION)), { status: 200 })
        : new Response('{}'),
    );
    await store.login('1234');
    await vi.waitFor(() =>
      expect(
        writes(again.calls).filter((c) => c.path !== '/api/login'),
      ).toHaveLength(1),
    );
    dispose.run();
  });

  it('un OK con el navegador sin red no intenta enviarlo; uno con otro OK esperando del mismo bloque va detrás', async () => {
    const net = server(documentServer);
    const { store, dispose } = setup('d1');
    await store.refresh();
    net.state.online = false;
    await store.toggleApproval('b-1');
    net.state.online = true;
    const before = net.attempts.length;
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await store.toggleApproval('b-1');
    expect(net.attempts.length).toBe(before);
    vi.restoreAllMocks();
    expect(store.sync.waiting().map((e) => e.kind)).toEqual([
      'block.approval',
      'block.approval',
    ]);
    // Puso y quitó: queda sin OK, y al volver la red se envían en ese orden.
    expect(store.snapshot()?.approvals).toEqual([]);
    await store.sync.flush();
    expect(writes(net.calls).map((c) => c.method)).toEqual(['PUT', 'DELETE']);
    dispose.run();
  });

  it('un OK con red y otro esperando del mismo bloque no se adelanta', async () => {
    const net = server(documentServer);
    const { store, dispose } = setup('d1');
    await store.refresh();
    net.state.online = false;
    await store.toggleApproval('b-1');
    net.state.online = true;
    await store.toggleApproval('b-1');
    await store.sync.flush();
    expect(writes(net.calls).map((c) => c.method)).toEqual(['PUT', 'DELETE']);
    dispose.run();
  });

  it('un OK que el servidor rechaza y se descarta deja el documento como estaba', async () => {
    const net = server((call) =>
      call.method === 'PUT'
        ? new Response('{"error":"forbidden"}', { status: 403 })
        : documentServer(call),
    );
    const { store, dispose } = setup('d1');
    await store.refresh();
    net.state.online = false;
    await store.toggleApproval('b-1');
    net.state.online = true;
    await store.sync.flush();
    const [stuck] = store.sync.stuck();
    expect(stuck).toMatchObject({ status: 'rejected' });
    await store.sync.discard(stuck?.id ?? '');
    expect(store.snapshot()?.approvals).toEqual([]);
    dispose.run();
  });
});

describe('rótulos para la bandeja', () => {
  it('lo que se encola lleva el título de la tarea o del documento', async () => {
    const net = server(documentServer);
    const { store, dispose } = setup('d1');
    await store.tasks.load();
    await store.loadDocuments();
    await store.refresh();
    net.state.online = false;
    await store.tasks.setDone('t1', true);
    await store.tasks.addComment('t1', 'Hola');
    await store.toggleApproval('b-1');
    await store.addComment({
      blockId: 'b-1',
      parentId: null,
      text: 'Ojo',
      blockExcerpt: '',
    });
    expect(
      store.sync.waiting().map((entry) => [entry.kind, entry.payload.label]),
    ).toEqual([
      ['task.patch', 'Hacer algo'],
      ['task.comment', 'Hacer algo'],
      ['block.approval', 'Plan de medios'],
      ['block.comment', 'Plan de medios'],
    ]);
    dispose.run();
  });
});

describe('la cola y la sesión', () => {
  it('cerrar sesión a propósito borra la cola; que venza no', async () => {
    const net = server();
    const manual = setup();
    await manual.store.tasks.load();
    net.state.online = false;
    await manual.store.tasks.setDone('t1', true);
    expect(await manual.outboxStore.list()).toHaveLength(1);
    manual.store.logout();
    await vi.waitFor(async () =>
      expect(await manual.outboxStore.list()).toEqual([]),
    );
    manual.dispose.run();

    net.state.online = true;
    const expired = setup();
    await expired.store.tasks.load();
    net.state.online = false;
    await expired.store.tasks.setDone('t1', true);
    net.state.online = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response('{"error":"unauthorized"}', { status: 401 }),
      ),
    );
    await expired.store.tasks.load();
    expect(expired.store.session()).toBeNull();
    expect(await expired.outboxStore.list()).toHaveLength(1);
    expired.dispose.run();
  });
});
