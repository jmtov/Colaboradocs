import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, createReviewApi } from './review.api';

afterEach(() => vi.unstubAllGlobals());

type Call = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
};

function stubFetch(response: () => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        method: init.method ?? 'GET',
        headers: init.headers as Record<string, string>,
        body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      });
      return response();
    }),
  );
  return calls;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function api(documentId: string | null = 'abierto') {
  return createReviewApi({
    documentId: () => documentId,
    getToken: () => 'token',
    onUnauthorized: () => undefined,
  });
}

describe('escrituras que pueden esperar en la cola', () => {
  it('un cambio de tarea manda la clave y la versión que vio', async () => {
    const calls = stubFetch(() => json({ id: 't1' }));
    await api().patchTask(
      't1',
      { done: true },
      { idempotencyKey: 'clave-0001', expectedVersion: 3 },
    );
    expect(calls[0]).toMatchObject({
      url: '/api/tasks/t1',
      method: 'PATCH',
      body: { done: true, expectedVersion: 3 },
    });
    expect(calls[0]?.headers['Idempotency-Key']).toBe('clave-0001');
  });

  it('sin opciones, el cambio de tarea se manda como siempre', async () => {
    const calls = stubFetch(() => json({ id: 't1' }));
    await api().patchTask('t1', { done: true });
    expect(calls[0]?.body).toEqual({ done: true });
    expect(calls[0]?.headers['Idempotency-Key']).toBeUndefined();
  });

  it('un comentario de tarea manda la clave', async () => {
    const calls = stubFetch(() => json({ id: 'c1' }, 201));
    await api().postTaskComment('t1', 'Hola', { idempotencyKey: 'clave-0002' });
    expect(calls[0]?.headers['Idempotency-Key']).toBe('clave-0002');
  });

  it('un comentario de bloque va al documento que se dijo, no al abierto, y manda la clave', async () => {
    const calls = stubFetch(() => json({ id: 'c1' }, 201));
    await api('otro-abierto').postComment(
      { blockId: 'b-1', text: 'Ojo', blockExcerpt: '', parentId: null },
      { documentId: 'su-documento', idempotencyKey: 'clave-0003' },
    );
    expect(calls[0]?.url).toBe('/api/documents/su-documento/comments');
    expect(calls[0]?.headers['Idempotency-Key']).toBe('clave-0003');
  });

  it('un OK va al documento que se dijo, aunque no haya ninguno abierto', async () => {
    const calls = stubFetch(() => new Response(null, { status: 204 }));
    const home = api(null);
    await home.putApproval('b-1', { documentId: 'su-documento' });
    await home.deleteApproval('b-1', { documentId: 'su-documento' });
    expect(calls.map((c) => [c.method, c.url])).toEqual([
      ['PUT', '/api/documents/su-documento/approvals/b-1'],
      ['DELETE', '/api/documents/su-documento/approvals/b-1'],
    ]);
  });

  it('un 409 trae la versión vigente en el error', async () => {
    const task = { id: 't1', version: 5 };
    stubFetch(() => json({ error: 'conflict', current: task }, 409));
    const error = await api()
      .patchTask('t1', { done: true }, { expectedVersion: 2 })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({
      code: 'conflict',
      status: 409,
      current: task,
    });
  });
});
