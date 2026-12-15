import type { SyncEntry, SyncOp } from '@colaboradocs/review-ui';
import { describe, expect, it } from 'vitest';
import {
  countChanges,
  describeEntry,
  describePatch,
  describeServerTask,
} from './SyncSheet.utils';

const entry = (payload: SyncOp): SyncEntry =>
  ({
    id: 'e1',
    seq: 1,
    scope: 'ana',
    kind: payload.kind,
    payload,
    status: 'rejected',
    createdAt: 0,
    updatedAt: 0,
  }) as SyncEntry;

describe('describePatch', () => {
  it('dice en palabras cada cambio y los une con «·»', () => {
    expect(describePatch({ done: true })).toBe('Marcar como hecha');
    expect(describePatch({ done: false })).toBe('Volver a abrir');
    expect(describePatch({ status: 'done' })).toBe('Marcar como hecha');
    expect(describePatch({ status: 'doing' })).toBe('Pasar a «En curso»');
    expect(describePatch({ title: 'Otro' })).toBe('Título: «Otro»');
    expect(describePatch({ description: null })).toBe('Quitar la descripción');
    expect(describePatch({ description: { type: 'doc', content: [] } })).toBe(
      'Cambiar la descripción',
    );
    expect(describePatch({ dueDate: null })).toBe('Quitar la fecha');
    expect(describePatch({ dueDate: '2026-12-20' })).toBe('Fecha: 2026-12-20');
    expect(describePatch({ blockedReason: null })).toBe('Quitar el bloqueo');
    expect(describePatch({ blockedReason: 'Falta el acta' })).toBe(
      'Bloqueada: «Falta el acta»',
    );
    expect(describePatch({ status: 'doing', title: 'Otro' })).toBe(
      'Pasar a «En curso» · Título: «Otro»',
    );
  });

  it('con estado y atajo, manda el estado', () => {
    expect(describePatch({ status: 'doing', done: true })).toBe(
      'Pasar a «En curso»',
    );
  });
});

describe('describeEntry', () => {
  it('un cambio de tarea lleva el título como sujeto, una línea por cambio y sin texto', () => {
    expect(
      describeEntry(
        entry({
          kind: 'task.patch',
          taskId: 't',
          patch: { done: true, title: 'Nuevo' },
          version: 1,
          label: 'Hacer algo',
        }),
      ),
    ).toEqual({
      kind: 'Tarea',
      subject: 'Hacer algo',
      lines: ['Marcar como hecha', 'Título: «Nuevo»'],
      text: null,
    });
  });

  it('un comentario conserva el texto que escribió la persona', () => {
    expect(
      describeEntry(
        entry({ kind: 'task.comment', taskId: 't', text: 'Mi texto' }),
      ),
    ).toEqual({
      kind: 'Comentario en una tarea',
      subject: null,
      lines: [],
      text: 'Mi texto',
    });
    expect(
      describeEntry(
        entry({
          kind: 'block.comment',
          documentId: 'd',
          label: 'Plan',
          comment: {
            blockId: 'b',
            parentId: null,
            text: 'Ojo',
            blockExcerpt: '',
          },
        }),
      ),
    ).toEqual({
      kind: 'Comentario en un párrafo',
      subject: 'Plan',
      lines: [],
      text: 'Ojo',
    });
  });

  it('un OK dice si se pone o se quita', () => {
    const base = {
      kind: 'block.approval',
      documentId: 'd',
      blockId: 'b',
    } as const;
    const put = describeEntry(entry({ ...base, approved: true }));
    expect(put.kind).toBe('OK en un bloque');
    expect(put.lines).toEqual(['Dar el OK']);
    expect(describeEntry(entry({ ...base, approved: false })).lines).toEqual([
      'Quitar el OK',
    ]);
  });
});

describe('describeServerTask', () => {
  it('resume cómo está ahora la tarea y quién la tocó por última vez', () => {
    expect(
      describeServerTask({
        title: 'Nuevo',
        status: 'doing',
        blockedReason: 'Falta',
        lastChange: { by: 'Ana', at: '2026-12-15T10:00:00.000Z' },
      }),
    ).toEqual({
      title: 'Nuevo',
      lines: ['Título: «Nuevo»', 'Estado: En curso', 'Bloqueada: «Falta»'],
      by: 'Ana',
      at: '2026-12-15T10:00:00.000Z',
    });
  });

  it('sin registro de quién cambió, queda sin nombre ni hora', () => {
    expect(describeServerTask({ status: 'done' })).toEqual({
      title: null,
      lines: ['Estado: Hecha'],
      by: null,
      at: null,
    });
    expect(
      describeServerTask({ status: 'done', lastChange: null })?.by,
    ).toBeNull();
  });

  it('sin nada que decir, null', () => {
    expect(describeServerTask(undefined)).toBeNull();
    expect(describeServerTask(null)).toBeNull();
    expect(describeServerTask('x')).toBeNull();
    expect(describeServerTask({})).toBeNull();
  });
});

describe('countChanges', () => {
  it('singular y plural', () => {
    expect(countChanges(1)).toBe('1 cambio');
    expect(countChanges(3)).toBe('3 cambios');
  });
});
