import { applyD1Migrations, env } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';

type Migrations = Parameters<typeof applyD1Migrations>[1];
type TestEnv = typeof env & {
  MIGRATIONS: Migrations;
  MIGRATION_DB: D1Database;
};

const { MIGRATIONS, MIGRATION_DB: db } = env as TestEnv;
const TARGET = MIGRATIONS.findIndex((m) => m.name.startsWith('0038_'));
const AT = '2026-12-01T00:00:00Z';

const rows = async (sql: string) => (await db.prepare(sql).all()).results;
const audit = (rowid: number, id: string, kind: string) =>
  `INSERT INTO audit_events (rowid, id, entity_kind, entity_id, actor_id, at, field)
   VALUES (${rowid}, '${id}', '${kind}', 'x', 'ana', '${AT}', 'published')`;

describe('migración 0038 con datos', () => {
  beforeAll(async () => {
    await applyD1Migrations(db, MIGRATIONS.slice(0, TARGET));
    await db.batch(
      [
        `INSERT INTO reviewers (id, name, pin_hash, created_at) VALUES ('ana', 'Ana', 'h', '${AT}')`,
        "INSERT INTO document_editors (document_id, kind, ref_id) VALUES ('principios', 'person', 'ana')",
        "INSERT INTO document_editors (document_id, kind, ref_id) VALUES ('principios', 'label', 'eje')",
        audit(7, 'b', 'document'),
        audit(9, 'a', 'task'),
      ].map((sql) => db.prepare(sql)),
    );
    await applyD1Migrations(db, MIGRATIONS.slice(0, TARGET + 1));
  });

  it('los editores de documentos pasan a la tabla común', async () => {
    expect(
      await rows(
        'SELECT resource_type, resource_id, kind, ref_id FROM resource_editors ORDER BY kind',
      ),
    ).toEqual([
      {
        resource_type: 'document',
        resource_id: 'principios',
        kind: 'label',
        ref_id: 'eje',
      },
      {
        resource_type: 'document',
        resource_id: 'principios',
        kind: 'person',
        ref_id: 'ana',
      },
    ]);
  });

  it('el historial queda igual, con su orden, y acepta presentaciones', async () => {
    await db.prepare(audit(20, 'c', 'deck')).run();
    expect(
      await rows(
        'SELECT rowid AS seq, id, entity_kind AS kind FROM audit_events ORDER BY rowid',
      ),
    ).toEqual([
      { seq: 7, id: 'b', kind: 'document' },
      { seq: 9, id: 'a', kind: 'task' },
      { seq: 20, id: 'c', kind: 'deck' },
    ]);
    expect(await rows('PRAGMA foreign_key_check')).toEqual([]);
  });
});
