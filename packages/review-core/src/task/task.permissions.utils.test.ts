import { describe, expect, it } from 'vitest';
import {
  canDeleteTask,
  canManageTask,
  canSeeTask,
  managesTaskLabels,
} from './task.permissions.utils';
import type { Task } from './task.types';

const ana = { id: 'ana', isAdmin: false, isAgent: false };
const luis = { id: 'luis', isAdmin: false, isAgent: false };
const admin = { id: 'adm', isAdmin: true, isAgent: false };

/** Creada por Ana y asignada a Luis. */
const task: Task = {
  id: 't',
  title: 'Algo',
  documentId: null,
  documentTitle: null,
  blockId: null,
  assigneeId: 'luis',
  assigneeName: 'Luis',
  assigneeMunicipality: null,
  assigneeAvatarAt: null,
  dueDate: '2026-11-25',
  doneAt: null,
  status: 'todo',
  description: null,
  descriptionText: '',
  labels: [],
  blockedReason: null,
  createdById: 'ana',
  createdByName: 'Ana',
  createdAt: '2026-11-19T10:00:00.000Z',
  version: 1,
};

describe('canSeeTask', () => {
  it('hoy todas las personas ven todas las tareas', () => {
    for (const viewer of [ana, luis, admin]) {
      expect(canSeeTask(viewer, task)).toBe(true);
    }
  });
});

describe('canManageTask', () => {
  it('el estado, o done, lo cambia quien la tiene; quien la creó no', () => {
    expect(canManageTask(luis, task, { status: 'doing' })).toBe(true);
    expect(canManageTask(luis, task, { done: true })).toBe(true);
    expect(canManageTask(ana, task, { status: 'doing' })).toBe(false);
    expect(canManageTask(ana, task, { done: true })).toBe(false);
  });

  it('título, fecha, documento, bloque y etiqueta, quien la creó; quien la tiene no', () => {
    for (const patch of [
      { title: 'Otro' },
      { dueDate: '2026-12-01' },
      { documentId: 'doc' },
      { blockId: 'b' },
      { labelIds: ['lbl'] },
      { labelIds: [] },
    ]) {
      expect(canManageTask(ana, task, patch)).toBe(true);
      expect(canManageTask(luis, task, patch)).toBe(false);
    }
  });

  it('asignársela a sí misma vale para cualquiera; pasarla a otra persona, solo a quien la tiene o a un admin', () => {
    // `task` la tiene Luis y la creó Ana.
    expect(canManageTask(ana, task, { assigneeId: 'ana' })).toBe(true);
    expect(canManageTask(admin, task, { assigneeId: 'ana' })).toBe(true);
    expect(canManageTask(luis, task, { assigneeId: 'ana' })).toBe(true);
    expect(canManageTask(ana, task, { assigneeId: 'otra' })).toBe(false);
    expect(canManageTask(luis, task, { assigneeId: 'otra' })).toBe(true);
  });

  it('un admin cambia lo que sea; una persona ajena, nada', () => {
    expect(canManageTask(admin, task, { status: 'done', title: 'x' })).toBe(
      true,
    );
    const other = { id: 'otra', isAdmin: false, isAgent: false };
    expect(canManageTask(other, task, { status: 'doing' })).toBe(false);
    expect(canManageTask(other, task, { title: 'x' })).toBe(false);
  });
});

describe('canDeleteTask', () => {
  it('quien la creó o un admin', () => {
    expect(canDeleteTask(ana, task)).toBe(true);
    expect(canDeleteTask(admin, task)).toBe(true);
    expect(canDeleteTask(luis, task)).toBe(false);
  });
});

describe('descripción', () => {
  it('la edita quien creó la tarea o un admin; quien solo la tiene asignada, no', () => {
    const patch = { description: null };
    expect(canManageTask(ana, task, patch)).toBe(true);
    expect(canManageTask(admin, task, patch)).toBe(true);
    expect(canManageTask(luis, task, patch)).toBe(false);
  });
});

describe('tarea sin asignado', () => {
  const nobody: Task = { ...task, assigneeId: null, assigneeName: null };

  it('el estado lo cambia quien la creó o un admin, no cualquiera ni quien tuvo otra', () => {
    expect(canManageTask(ana, nobody, { done: true })).toBe(true);
    expect(canManageTask(admin, nobody, { status: 'doing' })).toBe(true);
    expect(canManageTask(luis, nobody, { done: true })).toBe(false);
  });

  it('dejarla sin asignar (assigneeId null) es de quien la tiene o de un admin', () => {
    expect(canManageTask(ana, task, { assigneeId: null })).toBe(false);
    expect(canManageTask(luis, task, { assigneeId: null })).toBe(true);
    expect(canManageTask(admin, task, { assigneeId: null })).toBe(true);
  });

  it('una tarea sin asignado la puede tomar cualquiera, pero no pasarla a otra si no la creó', () => {
    expect(canManageTask(luis, nobody, { assigneeId: 'luis' })).toBe(true);
    expect(canManageTask(luis, nobody, { assigneeId: 'otra' })).toBe(false);
    expect(canManageTask(ana, nobody, { assigneeId: 'otra' })).toBe(true);
  });
});

describe('quien cuida una etiqueta (label:tasks)', () => {
  const careful = { ...ana, id: 'marta', managedLabelIds: ['eje'] };
  const labelled: Task = { ...task, labels: [{ id: 'eje', name: 'Eje' }] };

  it('managesTaskLabels: basta una de las etiquetas', () => {
    expect(managesTaskLabels(careful, ['otra', 'eje'])).toBe(true);
    expect(managesTaskLabels(careful, ['otra'])).toBe(false);
    expect(managesTaskLabels(careful, [])).toBe(false);
    expect(managesTaskLabels(ana, ['eje'])).toBe(false);
  });

  it('gestiona como un admin las tareas de su etiqueta, creadas o asignadas a otras personas', () => {
    for (const patch of [
      { assigneeId: 'luis' },
      { assigneeId: null },
      { title: 'Otro' },
      { status: 'doing' as const },
      { done: true },
      { labelIds: [] },
    ]) {
      expect(canManageTask(careful, labelled, patch)).toBe(true);
    }
  });

  it('no gestiona las de otra etiqueta ni las sin etiqueta, ni borra', () => {
    expect(canManageTask(careful, task, { assigneeId: null })).toBe(false);
    expect(canManageTask(careful, task, { title: 'X' })).toBe(false);
    const other: Task = { ...task, labels: [{ id: 'otra', name: 'Otra' }] };
    expect(canManageTask(careful, other, { status: 'doing' })).toBe(false);
    expect(canDeleteTask(careful, labelled)).toBe(false);
  });
});

describe('bloquear una tarea', () => {
  it('lo hace quien la tiene (como el estado), no quien solo la creó; un admin sí', () => {
    const patch = { blockedReason: 'Falta el audio' };
    expect(canManageTask(luis, task, patch)).toBe(true);
    expect(canManageTask(ana, task, patch)).toBe(false);
    expect(canManageTask(admin, task, patch)).toBe(true);
    expect(canManageTask(luis, task, { blockedReason: null })).toBe(true);
  });
});
