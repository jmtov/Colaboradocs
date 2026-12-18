import { SELF } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  postComment,
  resetDatabase,
  tokenFor,
} from './helpers';

let token: string;

const ticket = async () =>
  (
    (await (
      await authed(token, '/live/ticket', { method: 'POST' })
    ).json()) as { ticket: string }
  ).ticket;

const open = (value: string) =>
  SELF.fetch(`https://colaboradocs.test/api/live?ticket=${value}`, {
    headers: { Upgrade: 'websocket' },
  });

/** Quién está conectado llega por el mismo canal: aquí se miran los avisos de cambios. */
const isPresence = (event: MessageEvent) =>
  String(event.data).startsWith('{"type":"presence"');

beforeEach(async () => {
  await resetDatabase();
  token = await tokenFor(await createReviewer('Ana'));
});

describe('canal en vivo', () => {
  it('sin sesión no hay ticket, y sin ticket no hay conexión', async () => {
    expect((await api('/live/ticket', { method: 'POST' })).status).toBe(401);
    expect((await open('inventado')).status).toBe(401);
  });

  it('el ticket sirve una sola vez', async () => {
    const value = await ticket();
    const first = await open(value);
    expect(first.status).toBe(101);
    first.webSocket?.accept();
    first.webSocket?.close();
    expect((await open(value)).status).toBe(401);
  });

  it('avisa que hubo un comentario, sin su contenido', async () => {
    const { webSocket } = await open(await ticket());
    if (!webSocket) throw new Error('sin socket');
    const received = new Promise<string>((resolve) =>
      webSocket.addEventListener('message', (event) => {
        if (!isPresence(event)) resolve(String(event.data));
      }),
    );
    webSocket.accept();
    await postComment(token, { blockId: 'a-1', text: 'secreto' });
    expect(JSON.parse(await received)).toEqual({
      type: 'comments',
      documentId: 'principios',
    });
    webSocket.close();
  });

  it('avisa que se publicó un documento y quién lo publicó', async () => {
    const admin = await tokenFor(
      await createReviewer('Root', { isAdmin: true }),
    );
    const { webSocket } = await open(await ticket());
    if (!webSocket) throw new Error('sin socket');
    const events: unknown[] = [];
    webSocket.addEventListener('message', (event) => {
      if (!isPresence(event)) events.push(JSON.parse(String(event.data)));
    });
    webSocket.accept();

    const content = {
      id: 'mi-doc',
      title: 'Documento',
      version: '0.1',
      updated: '2026-11-10',
      sources: [],
      sections: [
        {
          id: 'intro',
          num: '1',
          title: 'Introducción',
          status: 'borrador',
          html: '<p>Hola</p>',
        },
      ],
    };
    const send = async (method: string, path: string, body: object) => {
      const response = await authed(admin, `/admin/documents/mi-doc${path}`, {
        method,
        body: JSON.stringify(body),
      });
      expect(response.ok).toBe(true);
    };
    // Las dos formas de publicar: subir el documento y publicar su borrador.
    await send('PUT', '', content);
    await send('PUT', '/draft', {
      content: { ...content, version: '0.2' },
      expectedRevision: 0,
    });
    await send('POST', '/publish', { expectedRevision: 1 });

    const published = {
      type: 'document',
      documentId: 'mi-doc',
      actorName: 'Root',
    };
    await vi.waitFor(() => expect(events).toEqual([published, published]));
    webSocket.close();
  });

  it('avisa de una tarea nueva y de un comentario en ella', async () => {
    const admin = await tokenFor(
      await createReviewer('Root', { isAdmin: true }),
    );
    const { webSocket } = await open(await ticket());
    if (!webSocket) throw new Error('sin socket');
    const events: unknown[] = [];
    webSocket.addEventListener('message', (event) => {
      if (!isPresence(event)) events.push(JSON.parse(String(event.data)));
    });
    webSocket.accept();

    const post = async (path: string, body: object) =>
      (await (
        await authed(admin, path, {
          method: 'POST',
          body: JSON.stringify(body),
        })
      ).json()) as { id: string };
    const task = await post('/tasks', { title: 'Volantes' });
    await post(`/tasks/${task.id}/comments`, { text: 'hola' });

    const tasks = { type: 'tasks', documentId: '' };
    await vi.waitFor(() => expect(events).toEqual([tasks, tasks]));
    webSocket.close();
  });

  describe('presencia', () => {
    type Online = {
      id: string;
      name: string;
      isAgent: boolean;
      documentIds: string[];
    };

    // El objeto en vivo es uno solo y sobrevive entre pruebas: cada prueba usa nombres propios
    // y mira solo a los suyos.
    let run: string;
    let anaToken: string;
    const person = async (name: string, isAgent = false) =>
      tokenFor(await createReviewer(`${name}-${run}`, { isAgent }));
    beforeEach(async () => {
      run = crypto.randomUUID();
      anaToken = await person('Ana');
    });

    /** Abre una conexión y va guardando el último aviso de presencia que recibe. */
    async function connect(as: string) {
      const { webSocket } = await open(
        (
          (await (
            await authed(as, '/live/ticket', { method: 'POST' })
          ).json()) as { ticket: string }
        ).ticket,
      );
      if (!webSocket) throw new Error('sin socket');
      const last: { online: Online[] | null } = { online: null };
      webSocket.addEventListener('message', (event) => {
        if (isPresence(event)) {
          last.online = (
            JSON.parse(String(event.data)) as { online: Online[] }
          ).online
            .filter((person) => person.name.endsWith(run))
            .map((person) => ({
              ...person,
              name: person.name.replace(`-${run}`, ''),
            }));
        }
      });
      webSocket.accept();
      return {
        socket: webSocket,
        last,
        send: (status: object) => webSocket.send(JSON.stringify(status)),
      };
    }

    const names = (last: { online: Online[] | null }) =>
      last.online?.map((person) => person.name);

    it('quien se conecta le aparece a los demás, y no a sí mismo', async () => {
      const luis = await person('Luis');
      const ana = await connect(anaToken);
      const other = await connect(luis);
      await vi.waitFor(() => expect(names(ana.last)).toEqual(['Luis']));
      await vi.waitFor(() => expect(names(other.last)).toEqual(['Ana']));
      ana.socket.close();
      other.socket.close();
    });

    it('«view» dice qué documento tiene abierto, y en segundo plano deja de contar', async () => {
      const luis = await person('Luis');
      const ana = await connect(anaToken);
      const other = await connect(luis);
      await vi.waitFor(() => expect(names(other.last)).toEqual(['Ana']));

      ana.send({ type: 'view', documentId: 'mi-doc', away: false });
      await vi.waitFor(() =>
        expect(other.last.online?.[0]?.documentIds).toEqual(['mi-doc']),
      );

      ana.send({ type: 'view', documentId: 'mi-doc', away: true });
      await vi.waitFor(() => expect(other.last.online).toEqual([]));
      ana.socket.close();
      other.socket.close();
    });

    it('al cerrar la conexión, los demás dejan de verla', async () => {
      const luis = await person('Luis');
      const ana = await connect(anaToken);
      const other = await connect(luis);
      await vi.waitFor(() => expect(names(other.last)).toEqual(['Ana']));
      ana.socket.close();
      await vi.waitFor(() => expect(other.last.online).toEqual([]));
      other.socket.close();
    });

    it('el agente solo aparece mientras tiene una sesión escuchando', async () => {
      const agent = await person('Claude', true);
      const ana = await connect(anaToken);
      const bot = await connect(agent);
      // Conectado pero sin escuchar: no cuenta.
      bot.send({ type: 'view', documentId: null, away: false });
      await vi.waitFor(() => expect(names(bot.last)).toEqual(['Ana']));
      expect(ana.last.online).toEqual([]);

      bot.send({ type: 'listening', listening: true });
      await vi.waitFor(() => expect(names(ana.last)).toEqual(['Claude']));
      expect(ana.last.online?.[0]?.isAgent).toBe(true);

      bot.send({ type: 'listening', listening: false });
      await vi.waitFor(() => expect(ana.last.online).toEqual([]));
      ana.socket.close();
      bot.socket.close();
    });

    it('una persona no puede declararse agente escuchando', async () => {
      const luis = await person('Luis');
      const ana = await connect(anaToken);
      const other = await connect(luis);
      await vi.waitFor(() => expect(names(other.last)).toEqual(['Ana']));
      other.send({ type: 'listening', listening: true });
      ana.send({ type: 'view', documentId: 'x', away: false });
      await vi.waitFor(() =>
        expect(other.last.online?.[0]?.documentIds).toEqual(['x']),
      );
      expect(other.last.online?.[0]?.isAgent).toBe(false);
      ana.socket.close();
      other.socket.close();
    });
  });
});
