import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { canEdit, listEditors, setEditors } from '@/access/editors.queries';

const AT = '2026-12-01T00:00:00Z';
const luis = { id: 'luis', isAdmin: false };
const document = { type: 'document', id: 'charla' } as const;
const deck = { type: 'deck', id: 'charla' } as const;

describe('editores por tipo de recurso', () => {
  beforeAll(async () => {
    await env.DB.prepare(
      `INSERT INTO reviewers (id, name, pin_hash, created_at) VALUES ('luis', 'Luis', 'h-luis', '${AT}')`,
    ).run();
    await setEditors(env.DB, deck, ['luis'], [], 'luis', AT);
  });

  it('ser editor de un deck no da nada sobre el documento con el mismo id', async () => {
    expect(await canEdit(env.DB, luis, deck)).toBe(true);
    expect(await canEdit(env.DB, luis, document)).toBe(false);
    expect((await listEditors(env.DB, document)).people).toEqual([]);
  });

  it('cambiar los editores del documento no toca los del deck', async () => {
    await setEditors(env.DB, document, ['luis'], [], 'luis', AT);
    await setEditors(env.DB, document, [], [], 'luis', AT);
    expect(await canEdit(env.DB, luis, deck)).toBe(true);
  });

  it('el historial anota cada tipo por separado', async () => {
    const { results } = await env.DB.prepare(
      "SELECT entity_kind AS kind, COUNT(*) AS n FROM audit_events WHERE entity_id = 'charla' GROUP BY 1 ORDER BY 1",
    ).all();
    expect(results).toEqual([
      { kind: 'deck', n: 1 },
      { kind: 'document', n: 2 },
    ]);
  });
});
