import { beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  resetDatabase,
  tokenFor,
} from './helpers';

type Call = { url: string };

describe('llamada del documento', () => {
  beforeEach(resetDatabase);

  it('sin sesión no da la sala', async () => {
    expect((await api('/documents/mi-doc/call')).status).toBe(401);
  });

  it('da una sala estable por documento, distinta entre documentos y sin el id en claro', async () => {
    const token = await tokenFor(await createReviewer('Ana'));
    const first = (await (
      await authed(token, '/documents/mi-doc/call')
    ).json()) as Call;
    const again = (await (
      await authed(token, '/documents/mi-doc/call')
    ).json()) as Call;
    const other = (await (
      await authed(token, '/documents/otro-doc/call')
    ).json()) as Call;

    expect(first.url).toMatch(
      /^https:\/\/meet\.jit\.si\/colaboradocs-[0-9a-f]{24}$/,
    );
    expect(again.url).toBe(first.url);
    expect(other.url).not.toBe(first.url);
    expect(first.url).not.toContain('mi-doc');
  });

  it('un id con forma inválida no existe', async () => {
    const token = await tokenFor(await createReviewer('Ana'));
    expect((await authed(token, '/documents/MI_DOC/call')).status).toBe(404);
  });
});
