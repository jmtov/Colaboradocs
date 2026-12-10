import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import migration from '../migrations/0013_labels.sql?raw';
import { createReviewer, resetDatabase } from './helpers';

/** Las sentencias de la migración (D1 `exec` no admite una sentencia en varias líneas). */
const statements = migration
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n')
  .split(';')
  .map((statement) => statement.trim())
  .filter(Boolean);

describe('migración 0013: etiquetas para todo', () => {
  beforeEach(resetDatabase);

  it('el relleno pasa las etiquetas de las tareas al catálogo y a item_labels, con los mismos ids', async () => {
    const ana = await createReviewer('Ana');
    await env.DB.prepare(
      "INSERT INTO task_labels (id, name, created_at) VALUES ('l1', 'Salud', '2026-11-01T00:00:00Z')",
    ).run();
    for (const [id, label] of [
      ['t1', 'l1'],
      ['t2', null],
    ]) {
      await env.DB.prepare(
        `INSERT INTO tasks (id, title, assignee_id, due_date, label_id, created_by, created_at)
         VALUES (?, 'Algo', ?, '2026-12-01', ?, ?, '2026-11-01T00:00:00Z')`,
      )
        .bind(id, ana.id, label, ana.id)
        .run();
    }
    const fills = statements.filter((statement) =>
      statement.startsWith('INSERT INTO'),
    );
    expect(fills).toHaveLength(2);
    for (const fill of fills) await env.DB.prepare(fill).run();
    expect(
      (await env.DB.prepare('SELECT id, name FROM labels').all()).results,
    ).toEqual([{ id: 'l1', name: 'Salud' }]);
    expect(
      (
        await env.DB.prepare(
          'SELECT kind, item_id, label_id FROM item_labels',
        ).all()
      ).results,
    ).toEqual([{ kind: 'task', item_id: 't1', label_id: 'l1' }]);
  });

  it('el nombre es único sin distinguir mayúsculas, y el tipo solo admite task, document o deck', async () => {
    const insert = (id: string, name: string) =>
      env.DB.prepare(
        'INSERT INTO labels (id, name, created_at) VALUES (?, ?, ?)',
      )
        .bind(id, name, '2026-11-01T00:00:00Z')
        .run();
    await insert('a', 'Salud');
    await expect(insert('b', 'SALUD')).rejects.toThrow();
    const link = (kind: string) =>
      env.DB.prepare(
        'INSERT INTO item_labels (kind, item_id, label_id) VALUES (?, ?, ?)',
      )
        .bind(kind, 'x', 'a')
        .run();
    for (const kind of ['task', 'document', 'deck']) await link(kind);
    await expect(link('theme')).rejects.toThrow();
  });

  it('no toca las tablas anteriores: task_labels y tasks.label_id siguen para el código viejo', () => {
    expect(migration).not.toMatch(/DROP|ALTER TABLE|RENAME/i);
  });
});
