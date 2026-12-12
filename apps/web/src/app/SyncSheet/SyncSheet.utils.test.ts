import type { SyncEntry, SyncOp } from '@colaboradocs/review-ui';
import { describe, expect, it } from 'vitest';
import {
  countChanges,
  describeCurrent,
  describeEntry,
  describePatch,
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
  it('un cambio de tarea lleva el título como sujeto y no tiene texto', () => {
    expect(
      describeEntry(
        entry({
          kind: 'task.patch',
          taskId: 't',
          patch: { done: true },
          version: 1,
          label: 'Hacer algo',
        }),
      ),
    ).toEqual({ what: 'Marcar como hecha', subject: 'Hacer algo', text: null });
  });

  it('un comentario conserva el texto que escribió la persona', () => {
    expect(
      describeEntry(
        entry({ kind: 'task.comment', taskId: 't', text: 'Mi texto' }),
      ),
    ).toEqual({
      what: 'Comentario en la tarea',
      subject: null,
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
      what: 'Comentario en el documento',
      subject: 'Plan',
      text: 'Ojo',
    });
  });

  it('un OK dice si se pone o se quita', () => {
    const base = {
      kind: 'block.approval',
      documentId: 'd',
      blockId: 'b',
    } as const;
    expect(describeEntry(entry({ ...base, approved: true })).what).toBe(
      'OK en un bloque',
    );
    expect(describeEntry(entry({ ...base, approved: false })).what).toBe(
      'Quitar el OK de un bloque',
    );
  });
});

describe('describeCurrent', () => {
  it('resume cómo está ahora la tarea', () => {
    expect(
      describeCurrent({
        title: 'Nuevo',
        status: 'doing',
        blockedReason: 'Falta',
      }),
    ).toBe('«Nuevo» · En curso · bloqueada: Falta');
    expect(describeCurrent({ status: 'done' })).toBe('Hecha');
  });

  it('sin nada que decir, null', () => {
    expect(describeCurrent(undefined)).toBeNull();
    expect(describeCurrent(null)).toBeNull();
    expect(describeCurrent('x')).toBeNull();
    expect(describeCurrent({})).toBeNull();
  });
});

describe('countChanges', () => {
  it('singular y plural', () => {
    expect(countChanges(1)).toBe('1 cambio');
    expect(countChanges(3)).toBe('3 cambios');
  });
});
