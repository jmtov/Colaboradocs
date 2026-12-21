import { applyD1Migrations, env } from 'cloudflare:test';
import type { Reviewer } from '@colaboradocs/review-core';
import { beforeAll, describe, expect, it } from 'vitest';
import { listNotifications } from '@/notification/notification.queries';

type Migrations = Parameters<typeof applyD1Migrations>[1];
type TestEnv = typeof env & {
  MIGRATIONS: Migrations;
  MIGRATION_DB: D1Database;
  MIGRATION_EMPTY_DB: D1Database;
};

const { MIGRATIONS, MIGRATION_DB, MIGRATION_EMPTY_DB } = env as TestEnv;
const TARGET = MIGRATIONS.findIndex((m) => m.name.startsWith('0037_'));
const BEFORE = MIGRATIONS.slice(0, TARGET);
const UNTIL = MIGRATIONS.slice(0, TARGET + 1);
const AT = '2026-12-01T00:00:00Z';

const rows = async (db: D1Database, sql: string) =>
  (await db.prepare(sql).all()).results;

const run = (db: D1Database, statements: string[]) =>
  db.batch(statements.map((sql) => db.prepare(sql)));

const person = (id: string, name: string) =>
  `INSERT INTO reviewers (id, name, pin_hash, created_at) VALUES ('${id}', '${name}', '${id}', '${AT}')`;

const docComment = (
  seq: number,
  id: string,
  parent: string,
  author: string,
  text: string,
  resolved = 'NULL',
) =>
  `INSERT INTO comments (rowid, id, document_id, block_id, parent_id, reviewer_id, text, block_excerpt, resolved_at, created_at, edited_at)
   VALUES (${seq}, '${id}', 'principios', 'a-1', ${parent}, '${author}', ${text}, 'extracto', ${resolved}, '${AT}', NULL)`;

const taskComment = (seq: number, id: string, task: string, author: string) =>
  `INSERT INTO task_comments (rowid, id, task_id, author_id, text, created_at, edited_at)
   VALUES (${seq}, '${id}', '${task}', '${author}', 'texto ${id}', '${AT}', '${AT}')`;

/** Qué comentarios tiene leídos cada persona, con la misma regla que usa el Worker. */
const readState = (db: D1Database, task: string, documents: string) =>
  rows(
    db,
    `SELECT r.id AS person, c.id AS comment, c.seq <= MAX(
         (SELECT seq FROM comment_baseline),
         COALESCE((SELECT seq FROM comment_reads WHERE reviewer_id = r.id AND thread_id = '*'), 0),
         COALESCE((SELECT seq FROM comment_reads WHERE reviewer_id = r.id AND thread_id = c.thread), 0)
       ) AS read FROM reviewers r, (${documents}) c
     UNION ALL
     SELECT r.id, c.id, c.seq <= MAX(
         (SELECT comment_seq FROM task_read_baseline),
         COALESCE((SELECT seq FROM task_reads WHERE reviewer_id = r.id AND item = 'comment:*'), 0),
         COALESCE((SELECT seq FROM task_reads WHERE reviewer_id = r.id AND item = 'comment:' || c.task), 0)
       ) FROM reviewers r, (${task}) c
     ORDER BY 1, 2`,
  );

const reviewer = (id: string, name: string): Reviewer =>
  ({ id, name, isAdmin: false, isAgent: false }) as Reviewer;

describe('migración 0037 con datos', () => {
  let readBefore: unknown[];
  let documentsBefore: unknown[];

  beforeAll(async () => {
    const db = MIGRATION_DB;
    await applyD1Migrations(db, BEFORE);
    await run(db, [
      person('ana', 'Ana'),
      person('luis', 'Luis'),
      // Sin marcas propias: para ella solo cuenta la línea base.
      person('eva', 'Eva'),
      `INSERT INTO documents (id, title, version, updated, content, created_at, updated_at)
       VALUES ('principios', 'Principios', '1', '1', '{}', '1', '1')`,
      ...['t1', 't2'].map(
        (id) =>
          `INSERT INTO tasks (id, title, assignee_id, due_date, created_by, created_at)
           VALUES ('${id}', 'Algo', 'ana', '2026-12-20', 'ana', '${AT}')`,
      ),
      // Con huecos en el rowid, un hilo, uno resuelto y uno borrado (el último).
      docComment(1, 'r1', 'NULL', 'ana', "'pregunta'"),
      docComment(2, 'r2', "'r1'", 'luis', "'respuesta'"),
      docComment(5, 'r3', 'NULL', 'luis', "'resuelto'", `'${AT}'`),
      docComment(7, 'r4', "'r1'", 'luis', "'otra'"),
      docComment(9, 'r5', "'r1'", 'ana', 'NULL'),
      taskComment(1, 'k1', 't1', 'luis'),
      taskComment(2, 'k2', 't2', 'luis'),
      taskComment(4, 'k3', 't1', 'luis'),
      taskComment(6, 'k4', 't2', 'luis'),
      'UPDATE comment_baseline SET seq = 1',
      `INSERT INTO comment_reads VALUES ('ana', 'r1', 2)`,
      `INSERT INTO comment_reads VALUES ('luis', '*', 5)`,
      'UPDATE task_read_baseline SET comment_seq = 1, event_seq = 3',
      `INSERT INTO task_reads VALUES ('ana', 'comment:t1', 4)`,
      `INSERT INTO task_reads VALUES ('ana', 'assignment:t1', 8)`,
      `INSERT INTO task_reads VALUES ('ana', 'assignment:*', 5)`,
      `INSERT INTO task_reads VALUES ('luis', 'comment:*', 2)`,
    ]);
    readBefore = await readState(
      db,
      'SELECT rowid AS seq, id, task_id AS task FROM task_comments',
      'SELECT rowid AS seq, id, COALESCE(parent_id, id) AS thread FROM comments',
    );
    documentsBefore = await rows(
      db,
      `SELECT rowid AS seq, id, document_id AS entity_id, block_id AS anchor, block_excerpt AS excerpt,
              parent_id, reviewer_id, text, resolved_at, created_at, edited_at
       FROM comments ORDER BY rowid`,
    );
    await applyD1Migrations(db, UNTIL);
  });

  it('los de documentos quedan iguales y con su rowid', async () => {
    expect(
      await rows(
        MIGRATION_DB,
        `SELECT rowid AS seq, id, entity_id, anchor, excerpt, parent_id, reviewer_id, text,
                resolved_at, created_at, edited_at
         FROM comments WHERE entity_kind = 'document' ORDER BY rowid`,
      ),
    ).toEqual(documentsBefore);
  });

  it('los de tareas van después, en el mismo orden y con sus datos', async () => {
    const tasks = await rows(
      MIGRATION_DB,
      `SELECT rowid AS seq, id, entity_id, reviewer_id, text, created_at, edited_at, anchor, parent_id
       FROM comments WHERE entity_kind = 'task' ORDER BY rowid`,
    );
    expect(tasks).toEqual(
      [
        [10, 'k1', 't1'],
        [11, 'k2', 't2'],
        [13, 'k3', 't1'],
        [15, 'k4', 't2'],
      ].map(([seq, id, task]) => ({
        seq,
        id,
        entity_id: task,
        reviewer_id: 'luis',
        text: `texto ${id}`,
        created_at: AT,
        edited_at: AT,
        anchor: null,
        parent_id: null,
      })),
    );
  });

  it('lo leído y lo no leído queda igual, y las marcas de asignación no se tocan', async () => {
    const after = await readState(
      MIGRATION_DB,
      "SELECT rowid AS seq, id, entity_id AS task FROM comments WHERE entity_kind = 'task'",
      "SELECT rowid AS seq, id, COALESCE(parent_id, id) AS thread FROM comments WHERE entity_kind = 'document'",
    );
    expect(after).toEqual(readBefore);
    // Hay de los dos: si todo saliera igual de leído, la comparación no diría nada.
    expect(new Set(after.map((row) => row.read))).toEqual(new Set([0, 1]));
    expect(
      await rows(
        MIGRATION_DB,
        "SELECT item, seq FROM task_reads WHERE item LIKE 'assignment:%' ORDER BY item",
      ),
    ).toEqual([
      { item: 'assignment:*', seq: 5 },
      { item: 'assignment:t1', seq: 8 },
    ]);
    expect(
      await rows(MIGRATION_DB, 'SELECT event_seq FROM task_read_baseline'),
    ).toEqual([{ event_seq: 3 }]);
  });

  it('las notificaciones del Worker cuentan lo mismo que había sin leer', async () => {
    // El código de hoy pide el esquema de hoy.
    await applyD1Migrations(MIGRATION_DB, MIGRATIONS);
    const feed = await listNotifications(MIGRATION_DB, reviewer('ana', 'Ana'));
    expect(feed.threads.map((t) => [t.rootId, t.unread])).toEqual([['r1', 1]]);
    // t1 leída hasta k3; en t2 solo k1 quedó bajo la línea base: k2 y k4 siguen nuevos.
    expect(
      feed.tasks
        .map((t) => [t.task.id, t.unread])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ).toEqual([
      ['t1', 0],
      ['t2', 2],
    ]);
  });

  it('el esquema queda limpio y con sus claves foráneas apuntando a `comments`', async () => {
    expect(await rows(MIGRATION_DB, 'PRAGMA foreign_key_check')).toEqual([]);
    expect(
      await rows(
        MIGRATION_DB,
        "SELECT name FROM sqlite_master WHERE name IN ('task_comments', 'comments_new', 'comments_offset', 'comments_document')",
      ),
    ).toEqual([]);
    expect(
      await rows(
        MIGRATION_DB,
        'SELECT "table" AS target FROM pragma_foreign_key_list(\'comments\') ORDER BY 1',
      ),
    ).toEqual([{ target: 'comments' }, { target: 'reviewers' }]);
    const insert = (kind: string, parent: string) =>
      MIGRATION_DB.prepare(
        `INSERT INTO comments (id, entity_kind, entity_id, parent_id, reviewer_id, created_at)
         VALUES (?, ?, 'x', ${parent}, 'ana', '${AT}')`,
      )
        .bind(crypto.randomUUID(), kind)
        .run();
    await expect(insert('theme', 'NULL')).rejects.toThrow(/CHECK/);
    await expect(insert('document', "'no-existe'")).rejects.toThrow(/FOREIGN/);
    await insert('document', "'r1'");
    expect(
      await rows(MIGRATION_DB, 'SELECT MAX(rowid) AS n FROM comments'),
    ).toEqual([{ n: 16 }]);
  });

  it('con las tablas vacías también corre', async () => {
    await applyD1Migrations(MIGRATION_EMPTY_DB, UNTIL);
    expect(
      await rows(MIGRATION_EMPTY_DB, 'SELECT COUNT(*) AS n FROM comments'),
    ).toEqual([{ n: 0 }]);
    expect(
      await rows(
        MIGRATION_EMPTY_DB,
        'SELECT comment_seq FROM task_read_baseline',
      ),
    ).toEqual([{ comment_seq: 0 }]);
  });
});
