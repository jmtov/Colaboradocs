import { describe, expect, it } from 'vitest';
import { diffTask } from './task.history.utils';
import type { Task } from './task.types';

const task: Task = {
  id: 't',
  title: 'Escribir',
  documentId: null,
  documentTitle: null,
  blockId: null,
  assigneeId: 'luis',
  assigneeName: 'Luis',
  assigneeMunicipality: null,
  assigneeAvatarAt: null,
  dueDate: '2026-12-20',
  doneAt: null,
  status: 'todo',
  description: null,
  descriptionText: '',
  labels: [{ id: 'b', name: 'B' }],
  blockedReason: null,
  createdById: 'ana',
  createdByName: 'Ana',
  createdAt: '2026-12-01T10:00:00.000Z',
  version: 1,
};

describe('diffTask', () => {
  it('lista solo lo que cambia, con el valor de antes y el de después', () => {
    expect(
      diffTask(task, {
        title: 'Escribir',
        dueDate: null,
        assigneeId: 'ana',
        status: 'doing',
      }),
    ).toEqual([
      { field: 'dueDate', from: '2026-12-20', to: null },
      { field: 'assigneeId', from: 'luis', to: 'ana' },
      { field: 'status', from: 'todo', to: 'doing' },
    ]);
  });

  it('done es un atajo de status; las etiquetas se comparan sin importar el orden', () => {
    expect(diffTask(task, { done: true })).toEqual([
      { field: 'status', from: 'todo', to: 'done' },
    ]);
    expect(diffTask(task, { labelIds: ['b'] })).toEqual([]);
    expect(diffTask(task, { labelIds: ['b', 'a'] })).toEqual([
      { field: 'labelIds', from: '["b"]', to: '["a","b"]' },
    ]);
  });

  it('cambiar de documento registra que el bloque se soltó', () => {
    const withBlock = { ...task, documentId: 'd1', blockId: 'x' };
    expect(diffTask(withBlock, { documentId: 'd2' })).toEqual([
      { field: 'documentId', from: 'd1', to: 'd2' },
      { field: 'blockId', from: 'x', to: null },
    ]);
  });

  it('el bloqueo entra al historial con el motivo de antes y el de después', () => {
    expect(diffTask(task, { blockedReason: 'Falta el audio' })).toEqual([
      { field: 'blockedReason', from: null, to: 'Falta el audio' },
    ]);
    expect(
      diffTask(
        { ...task, blockedReason: 'Falta el audio' },
        { blockedReason: null },
      ),
    ).toEqual([{ field: 'blockedReason', from: 'Falta el audio', to: null }]);
    expect(diffTask(task, { blockedReason: null })).toEqual([]);
  });
});
