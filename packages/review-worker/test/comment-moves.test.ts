import type {
  DocumentContent,
  ReviewSnapshot,
} from '@colaboradocs/review-core';
import { documentBlocks } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import { authed, createReviewer, resetDatabase, tokenFor } from './helpers';

function sample(html: string): DocumentContent {
  return {
    id: 'mi-doc',
    title: 'Mi documento',
    version: '0.1',
    updated: '2026-11-10',
    sources: [],
    sections: [
      { id: 'intro', num: '1', title: 'Intro', status: 'borrador', html },
    ],
  };
}

const OLD = '<p>La reunión queda para el lunes en la tarde</p>';
const NEW = '<p>La reunión queda para el martes en la tarde</p>';

function idOf(html: string): string {
  const [id] = documentBlocks(sample(html)).keys();
  if (!id) throw new Error('sin bloque');
  return id;
}

let token: string;

const save = (html: string) =>
  authed(token, '/admin/documents/mi-doc', {
    method: 'PUT',
    body: JSON.stringify(sample(html)),
  });

const snapshot = async () =>
  (await (
    await authed(token, '/documents/mi-doc/review')
  ).json()) as ReviewSnapshot;

beforeEach(async () => {
  await resetDatabase();
  token = await tokenFor(await createReviewer('Admin', { isAdmin: true }));
  await save(OLD);
  const blockId = idOf(OLD);
  await authed(token, '/documents/mi-doc/comments', {
    method: 'POST',
    body: JSON.stringify({ blockId, text: 'ojo', blockExcerpt: 'viejo' }),
  });
  await authed(token, `/documents/mi-doc/approvals/${blockId}`, {
    method: 'PUT',
  });
});

describe('los hilos al reemplazar un documento', () => {
  it('siguen al párrafo retocado, con su extracto nuevo; el OK se queda', async () => {
    expect((await save(NEW)).status).toBe(200);
    const { comments, approvals } = await snapshot();
    expect(comments.map((c) => [c.blockId, c.blockExcerpt])).toEqual([
      [idOf(NEW), 'La reunión queda para el martes en la tarde'],
    ]);
    expect(approvals.map((a) => a.blockId)).toEqual([idOf(OLD)]);
  });

  it('no se mueven si el párrafo se reescribió', async () => {
    await save('<p>El presupuesto lo revisa la junta</p>');
    const { comments } = await snapshot();
    expect(comments.map((c) => c.blockId)).toEqual([idOf(OLD)]);
  });
});
