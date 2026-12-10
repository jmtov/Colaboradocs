import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import migration from '../migrations/0012_task_status_label.sql?raw';
import { createReviewer, resetDatabase } from './helpers';

/** Las sentencias de la migración (D1 `exec` no admite una sentencia en varias líneas). */
const statements = migration
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n')
  .split(';')
  .map((statement) => statement.trim())
  .filter(Boolean);

async function insertTask(
  id: string,
  doneAt: string | null,
  reviewerId: string,
) {
  await env.DB.prepare(
    `INSERT INTO tasks (id, title, assignee_id, due_date, done_at, created_by, created_at)
     VALUES (?, 'Algo', ?, '2026-12-01', ?, ?, '2026-11-01T00:00:00Z')`,
  )
    .bind(id, reviewerId, doneAt, reviewerId)
    .run();
}

describe('migración 0012: estado y etiqueta', () => {
  beforeEach(resetDatabase);

  it('una tarea sin estado queda por hacer y sin etiqueta (retrocompatible)', async () => {
    const ana = await createReviewer('Ana');
    await insertTask('t1', null, ana.id);
    const row = await env.DB.prepare(
      'SELECT status, label_id FROM tasks WHERE id = ?',
    )
      .bind('t1')
      .first();
    expect(row).toEqual({ status: 'todo', label_id: null });
  });

  it('el relleno pasa a «done» las que ya tenían fecha de cierre y deja las demás', async () => {
    const ana = await createReviewer('Ana');
    await insertTask('hecha', '2026-11-10T00:00:00Z', ana.id);
    await insertTask('pendiente', null, ana.id);
    const backfill = statements.find((statement) =>
      statement.startsWith('UPDATE tasks SET status'),
    );
    expect(backfill).toBeDefined();
    await env.DB.prepare(backfill as string).run();
    const { results } = await env.DB.prepare(
      'SELECT id, status FROM tasks ORDER BY id',
    ).all();
    expect(results).toEqual([
      { id: 'hecha', status: 'done' },
      { id: 'pendiente', status: 'todo' },
    ]);
  });

  it('la base rechaza un estado que no sea todo, doing o done', async () => {
    const ana = await createReviewer('Ana');
    await insertTask('t1', null, ana.id);
    for (const status of ['todo', 'doing', 'done']) {
      await env.DB.prepare('UPDATE tasks SET status = ? WHERE id = ?')
        .bind(status, 't1')
        .run();
    }
    await expect(
      env.DB.prepare('UPDATE tasks SET status = ? WHERE id = ?')
        .bind('blocked', 't1')
        .run(),
    ).rejects.toThrow();
  });

  it('el nombre de una etiqueta es único sin distinguir mayúsculas', async () => {
    const insert = (id: string, name: string) =>
      env.DB.prepare(
        'INSERT INTO task_labels (id, name, created_at) VALUES (?, ?, ?)',
      )
        .bind(id, name, '2026-11-01T00:00:00Z')
        .run();
    await insert('a', 'Salud');
    await expect(insert('b', 'SALUD')).rejects.toThrow();
    await insert('c', 'Otra');
  });

  it('crea el índice por etiqueta, estado y fecha', async () => {
    const row = await env.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'tasks_label'",
    ).first<{ sql: string }>();
    expect(row?.sql).toContain('label_id, status, due_date');
  });
});
