import { describe, expect, it } from 'vitest';
import { MAX_TASK_BATCH, MAX_TASK_COMMENT_LENGTH } from './task.constants';
import type { Task } from './task.types';
import {
  applyTaskPatch,
  compareTasks,
  dueState,
  groupTasks,
  groupTasksByLabel,
  groupTasksByStatus,
  isQueueableTaskPatch,
  statusOfPatch,
  validateNewTask,
  validateNewTasks,
  validateTaskComment,
  validateTaskOrder,
  validateTaskPatch,
} from './task.utils';

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 't',
    title: 'Hacer algo',
    documentId: null,
    documentTitle: null,
    blockId: null,
    assigneeId: 'r1',
    assigneeName: 'Ana',
    assigneeMunicipality: null,
    assigneeAvatarAt: null,
    dueDate: '2026-11-25',
    doneAt: null,
    status: 'todo',
    description: null,
    descriptionText: '',
    labels: [],
    blockedReason: null,
    createdById: 'r1',
    createdByName: 'Ana',
    createdAt: '2026-11-19T10:00:00.000Z',
    version: 1,
    ...overrides,
  };
}

describe('validateNewTask', () => {
  it('limpia un título y deja lo demás en su sitio', () => {
    const result = validateNewTask({
      title: '  Escribir a la persona ',
      dueDate: '2026-11-21',
      documentId: 'acta-2026-11-18',
      blockId: 'b-uno',
    });
    expect(result).toEqual({
      ok: true,
      value: {
        title: 'Escribir a la persona',
        dueDate: '2026-11-21',
        documentId: 'acta-2026-11-18',
        blockId: 'b-uno',
      },
    });
  });

  it('sin documento ni persona: tarea suelta, sin asignado explícito', () => {
    const result = validateNewTask({ title: 'x', dueDate: '2026-11-21' });
    expect(result).toEqual({
      ok: true,
      value: {
        title: 'x',
        dueDate: '2026-11-21',
        documentId: null,
        blockId: null,
      },
    });
  });

  it('rechaza título vacío o largo, fecha mala, ids malos y bloque sin documento', () => {
    for (const body of [
      { title: '  ', dueDate: '2026-11-21' },
      { title: 'x'.repeat(201), dueDate: '2026-11-21' },
      { title: 'x', dueDate: '2026-02-30' },
      { title: 'x', dueDate: '2026-11-21', documentId: 'MAL ID' },
      { title: 'x', dueDate: '2026-11-21', blockId: 'b-uno' },
      { title: 'x', dueDate: '2026-11-21', assigneeId: 5 },
    ]) {
      expect(validateNewTask(body).ok, JSON.stringify(body)).toBe(false);
    }
    expect(validateNewTask(null).ok).toBe(false);
    expect(validateNewTask([]).ok).toBe(false);
  });
});

describe('validateTaskPatch', () => {
  it('acepta asociar a un documento, un bloque o soltarlos con null', () => {
    expect(
      validateTaskPatch({ documentId: 'guia', blockId: 'intro-ab12' }),
    ).toEqual({
      ok: true,
      value: { documentId: 'guia', blockId: 'intro-ab12' },
    });
    expect(validateTaskPatch({ documentId: null })).toEqual({
      ok: true,
      value: { documentId: null },
    });
  });

  it('rechaza ids inválidos y un bloque con el documento en null', () => {
    expect(validateTaskPatch({ documentId: 'No Válido' }).ok).toBe(false);
    expect(validateTaskPatch({ blockId: 'Mal Id' }).ok).toBe(false);
    expect(
      validateTaskPatch({ documentId: null, blockId: 'intro-ab12' }).ok,
    ).toBe(false);
  });

  it('acepta cada campo y exige al menos uno', () => {
    expect(validateTaskPatch({ done: true })).toEqual({
      ok: true,
      value: { done: true },
    });
    expect(
      validateTaskPatch({ title: ' Nuevo ', dueDate: '2026-12-01' }),
    ).toEqual({ ok: true, value: { title: 'Nuevo', dueDate: '2026-12-01' } });
    expect(validateTaskPatch({}).ok).toBe(false);
  });

  it('rechaza tipos y fechas inválidos', () => {
    for (const body of [
      { done: 'si' },
      { dueDate: '2026-02-30' },
      { title: '' },
      { assigneeId: '' },
    ]) {
      expect(validateTaskPatch(body).ok, JSON.stringify(body)).toBe(false);
    }
  });
});

describe('dueState', () => {
  const today = '2026-11-20';
  it('hecha, vencida, hoy, pronto (hasta 7 días) y más adelante', () => {
    expect(dueState(task({ doneAt: '2026-11-19T10:00:00Z' }), today)).toBe(
      'done',
    );
    expect(dueState(task({ dueDate: '2026-11-19' }), today)).toBe('overdue');
    expect(dueState(task({ dueDate: '2026-11-20' }), today)).toBe('today');
    expect(dueState(task({ dueDate: '2026-11-27' }), today)).toBe('soon');
    expect(dueState(task({ dueDate: '2026-11-28' }), today)).toBe('later');
  });

  it('una vencida hecha cuenta como hecha, no como vencida', () => {
    expect(
      dueState(
        task({ dueDate: '2026-01-01', doneAt: '2026-01-02T00:00:00Z' }),
        today,
      ),
    ).toBe('done');
  });
});

describe('compareTasks', () => {
  it('pendientes por fecha antes que las hechas; las hechas, la más reciente primero', () => {
    const late = task({ id: 'late', dueDate: '2026-11-30' });
    const soon = task({ id: 'soon', dueDate: '2026-11-21' });
    const sameDayNewer = task({
      id: 'newer',
      dueDate: '2026-11-21',
      createdAt: '2026-11-20T10:00:00.000Z',
    });
    const doneOld = task({ id: 'doneOld', doneAt: '2026-11-10T00:00:00Z' });
    const doneNew = task({ id: 'doneNew', doneAt: '2026-11-15T00:00:00Z' });
    const sorted = [doneOld, late, sameDayNewer, doneNew, soon].sort(
      compareTasks,
    );
    expect(sorted.map((t) => t.id)).toEqual([
      'soon',
      'newer',
      'late',
      'doneNew',
      'doneOld',
    ]);
  });
});

describe('groupTasks', () => {
  it('reparte en vencidas, esta semana (hoy incluido), más adelante y hechas; sin grupos vacíos', () => {
    const today = '2026-11-20';
    const groups = groupTasks(
      [
        task({ id: 'later', dueDate: '2026-12-30' }),
        task({ id: 'today', dueDate: '2026-11-20' }),
        task({ id: 'old', dueDate: '2026-11-01' }),
        task({ id: 'soon', dueDate: '2026-11-25' }),
        task({ id: 'done', doneAt: '2026-11-10T00:00:00Z' }),
      ],
      today,
    );
    expect(groups.map((g) => [g.key, g.tasks.map((t) => t.id)])).toEqual([
      ['overdue', ['old']],
      ['week', ['today', 'soon']],
      ['later', ['later']],
      ['done', ['done']],
    ]);
    expect(groupTasks([task({ dueDate: '2026-12-30' })], today)).toHaveLength(
      1,
    );
    expect(groupTasks([], today)).toEqual([]);
  });
});

describe('validateNewTasks', () => {
  const ok = { title: 'Una', dueDate: '2026-12-01' };

  it('acepta una lista y limpia cada tarea', () => {
    const checked = validateNewTasks({
      tasks: [ok, { ...ok, title: ' Dos ' }],
    });
    expect(checked.ok && checked.value.map((t) => t.title)).toEqual([
      'Una',
      'Dos',
    ]);
  });

  it('rechaza lo que no es una lista con tareas o pasa del máximo', () => {
    for (const input of [null, {}, { tasks: 'x' }, { tasks: [] }]) {
      expect(validateNewTasks(input).ok).toBe(false);
    }
    const many = {
      tasks: Array.from({ length: MAX_TASK_BATCH + 1 }, () => ok),
    };
    expect(validateNewTasks(many).ok).toBe(false);
  });

  it('dice qué tarea falló', () => {
    const checked = validateNewTasks({ tasks: [ok, { title: '' }] });
    expect(
      !checked.ok && checked.errors.every((e) => e.startsWith('Tarea 2:')),
    ).toBe(true);
  });
});

describe('estado y etiqueta al crear', () => {
  const base = { title: 'Algo', dueDate: '2026-11-21' };

  it('acepta etiquetas y un estado, y sin ellos no los pone', () => {
    expect(
      validateNewTask({
        ...base,
        labelIds: ['lbl-1', 'lbl-2'],
        status: 'doing',
      }),
    ).toMatchObject({
      ok: true,
      value: { labelIds: ['lbl-1', 'lbl-2'], status: 'doing' },
    });
    const plain = validateNewTask(base);
    expect(plain.ok && 'status' in plain.value).toBe(false);
    expect(plain.ok && 'labelIds' in plain.value).toBe(false);
  });

  it('rechaza un estado desconocido y una etiqueta con forma inválida', () => {
    for (const extra of [
      { status: 'blocked' },
      { status: 1 },
      { labelIds: ['Con Espacios'] },
      { labelIds: 'lbl' },
    ]) {
      expect(validateNewTask({ ...base, ...extra }).ok).toBe(false);
    }
  });
});

describe('estado y etiqueta al cambiar', () => {
  it('acepta status y labelIds (la lista vacía las quita todas)', () => {
    expect(validateTaskPatch({ status: 'doing' })).toEqual({
      ok: true,
      value: { status: 'doing' },
    });
    expect(validateTaskPatch({ labelIds: ['lbl-1'] })).toEqual({
      ok: true,
      value: { labelIds: ['lbl-1'] },
    });
    expect(validateTaskPatch({ labelIds: [] })).toEqual({
      ok: true,
      value: { labelIds: [] },
    });
  });

  it('rechaza un estado o una etiqueta inválidos', () => {
    expect(validateTaskPatch({ status: 'nope' }).ok).toBe(false);
    expect(validateTaskPatch({ labelIds: ['No Valida'] }).ok).toBe(false);
    expect(validateTaskPatch({ labelIds: null }).ok).toBe(false);
    expect(validateTaskPatch({ labelIds: 'lbl' }).ok).toBe(false);
  });

  it('done y status juntos tienen que coincidir', () => {
    expect(validateTaskPatch({ done: true, status: 'done' }).ok).toBe(true);
    expect(validateTaskPatch({ done: false, status: 'doing' }).ok).toBe(true);
    expect(validateTaskPatch({ done: true, status: 'doing' }).ok).toBe(false);
    expect(validateTaskPatch({ done: false, status: 'done' }).ok).toBe(false);
  });

  it('statusOfPatch: status gana; done es un atajo; sin ninguno no toca', () => {
    expect(statusOfPatch({ status: 'doing' })).toBe('doing');
    expect(statusOfPatch({ done: true })).toBe('done');
    expect(statusOfPatch({ done: false })).toBe('todo');
    expect(statusOfPatch({})).toBeUndefined();
  });
});

describe('groupTasksByStatus', () => {
  it('reparte en curso, por hacer y hechas, cada una por fecha; sin grupos vacíos', () => {
    const groups = groupTasksByStatus([
      task({ id: 'a', status: 'todo', dueDate: '2026-11-30' }),
      task({ id: 'b', status: 'doing', dueDate: '2026-12-05' }),
      task({ id: 'c', status: 'todo', dueDate: '2026-11-26' }),
      task({
        id: 'd',
        status: 'done',
        doneAt: '2026-11-20T00:00:00.000Z',
      }),
    ]);
    expect(groups.map((group) => group.status)).toEqual([
      'doing',
      'todo',
      'done',
    ]);
    expect(groups[1]?.tasks.map((item) => item.id)).toEqual(['c', 'a']);
    expect(
      groupTasksByStatus([task({ status: 'todo' })]).map((g) => g.status),
    ).toEqual(['todo']);
  });
});

describe('descripción en crear y editar', () => {
  const base = { title: 'x', dueDate: '2026-11-21' };

  it('al crear acepta texto plano y lo guarda como documento; sin texto, no la lleva', () => {
    const result = validateNewTask({ ...base, description: 'Uno\n\n- a' });
    expect(result.ok && result.value.description?.content).toHaveLength(2);
    const empty = validateNewTask({ ...base, description: '  ' });
    expect(empty.ok && 'description' in empty.value).toBe(false);
  });

  it('al crear rechaza una descripción con formato no admitido', () => {
    const result = validateNewTask({
      ...base,
      description: { type: 'doc', content: [{ type: 'heading' }] },
    });
    expect(result.ok).toBe(false);
  });

  it('al editar, null la quita y un texto la cambia; lo inválido falla', () => {
    const quitar = validateTaskPatch({ description: null });
    expect(quitar.ok && quitar.value.description).toBeNull();
    const poner = validateTaskPatch({ description: 'hola' });
    expect(poner.ok && poner.value.description?.type).toBe('doc');
    expect(validateTaskPatch({ description: 5 }).ok).toBe(false);
  });
});

describe('sin asignado', () => {
  it('assigneeId: null al crear queda en null (a nadie); sin él, no viene (a quien la crea)', () => {
    const nadie = validateNewTask({
      title: 'x',
      dueDate: '2026-11-21',
      assigneeId: null,
    });
    expect(nadie.ok && nadie.value.assigneeId).toBeNull();
    const omitido = validateNewTask({ title: 'x', dueDate: '2026-11-21' });
    expect(omitido.ok && 'assigneeId' in omitido.value).toBe(false);
  });

  it('al editar, null deja la tarea sin asignar; un texto vacío sigue siendo inválido', () => {
    const quitar = validateTaskPatch({ assigneeId: null });
    expect(quitar.ok && quitar.value.assigneeId).toBeNull();
    expect(validateTaskPatch({ assigneeId: '' }).ok).toBe(false);
  });
});

describe('groupTasksByLabel', () => {
  const a = { id: 'a', name: 'Redes' };
  const b = { id: 'b', name: 'Prensa' };

  it('una sección por etiqueta en el orden del catálogo, «sin etiqueta» al final y sin secciones vacías', () => {
    const groups = groupTasksByLabel(
      [
        task({ id: '1', labels: [b], dueDate: '2026-12-02' }),
        task({ id: '2', labels: [] }),
        task({ id: '3', labels: [a], dueDate: '2026-12-03' }),
        task({ id: '4', labels: [a], dueDate: '2026-12-01' }),
      ],
      [a, b, { id: 'c', name: 'Vacía' }],
    );
    expect(groups.map((g) => g.label?.id ?? null)).toEqual(['a', 'b', null]);
    // dentro de cada sección, por fecha
    expect(groups[0]?.tasks.map((t) => t.id)).toEqual(['4', '3']);
  });

  it('una tarea con varias etiquetas sale en cada una', () => {
    const groups = groupTasksByLabel(
      [task({ id: '1', labels: [a, b] })],
      [a, b],
    );
    expect(groups.map((g) => g.tasks.map((t) => t.id))).toEqual([['1'], ['1']]);
  });

  it('una etiqueta que ya no está en el catálogo cuenta como ninguna: la tarea no se pierde', () => {
    const groups = groupTasksByLabel([task({ id: 'x', labels: [a] })], []);
    expect(groups.map((g) => [g.label, g.tasks.map((t) => t.id)])).toEqual([
      [null, ['x']],
    ]);
  });
});

describe('keepEmpty (columnas visibles aunque estén vacías)', () => {
  it('por fecha, por estado y por etiqueta devuelven todos los grupos, en su orden', () => {
    expect(
      groupTasks([], '2026-12-10', { keepEmpty: true }).map((g) => g.key),
    ).toEqual(['overdue', 'week', 'later', 'undated', 'done']);
    expect(
      groupTasksByStatus([], { keepEmpty: true }).map((g) => g.status),
    ).toEqual(['doing', 'todo', 'done']);
    const a = { id: 'a', name: 'Redes' };
    expect(
      groupTasksByLabel([], [a], { keepEmpty: true }).map(
        (g) => g.label?.id ?? null,
      ),
    ).toEqual(['a', null]);
  });

  it('sin keepEmpty siguen sin salir los vacíos', () => {
    expect(groupTasks([], '2026-12-10')).toEqual([]);
    expect(groupTasksByStatus([])).toEqual([]);
  });
});

describe('groupTasksByStatus con orden propio', () => {
  it('reparte en el orden pedido', () => {
    const groups = groupTasksByStatus(
      [
        task({ id: '1', status: 'doing' }),
        task({ id: '2', status: 'todo' }),
        task({ id: '3', status: 'done', doneAt: '2026-12-01T00:00:00Z' }),
      ],
      { order: ['todo', 'doing', 'done'] },
    );
    expect(groups.map((g) => g.status)).toEqual(['todo', 'doing', 'done']);
  });
});

describe('tareas sin fecha', () => {
  it('se crean sin dueDate o con null, y se les puede quitar la fecha', () => {
    for (const input of [{ title: 'A' }, { title: 'A', dueDate: null }]) {
      const checked = validateNewTask(input);
      expect(checked.ok && checked.value.dueDate).toBeNull();
    }
    expect(validateNewTask({ title: 'A', dueDate: 'mañana' }).ok).toBe(false);
    const patch = validateTaskPatch({ dueDate: null });
    expect(patch.ok && patch.value.dueDate).toBeNull();
  });

  it('no está vencida ni cercana: es «undated», va al final de las pendientes y en su grupo', () => {
    const today = '2026-12-10';
    const none = task({ id: 'n', dueDate: null });
    expect(dueState(none, today)).toBe('undated');
    const later = task({ id: 'l', dueDate: '2027-03-01' });
    expect([none, later].sort(compareTasks).map((t) => t.id)).toEqual([
      'l',
      'n',
    ]);
    expect(
      groupTasks([none, later], today).map((g) => [g.key, g.tasks.length]),
    ).toEqual([
      ['later', 1],
      ['undated', 1],
    ]);
  });
});

describe('validateTaskOrder', () => {
  it('acepta la etiqueta y los ids de las tareas en orden', () => {
    expect(validateTaskOrder({ labelId: 'eje', taskIds: ['a', 'b'] })).toEqual({
      ok: true,
      value: { labelId: 'eje', taskIds: ['a', 'b'] },
    });
  });

  it('rechaza lo que no es un orden: sin etiqueta, vacío, repetido o con ids raros', () => {
    for (const input of [
      null,
      [],
      { taskIds: ['a'] },
      { labelId: 'eje', taskIds: [] },
      { labelId: 'eje', taskIds: ['a', 'a'] },
      { labelId: 'eje', taskIds: ['A B'] },
      { labelId: 'eje', taskIds: [1] },
      { labelId: 'Eje!', taskIds: ['a'] },
    ]) {
      expect(validateTaskOrder(input).ok).toBe(false);
    }
  });
});

describe('validateTaskPatch: bloqueo', () => {
  it('guarda el motivo sin espacios sobrantes; vacío o null quitan el bloqueo', () => {
    expect(validateTaskPatch({ blockedReason: '  Falta el audio ' })).toEqual({
      ok: true,
      value: { blockedReason: 'Falta el audio' },
    });
    expect(validateTaskPatch({ blockedReason: '  ' })).toEqual({
      ok: true,
      value: { blockedReason: null },
    });
    expect(validateTaskPatch({ blockedReason: null })).toEqual({
      ok: true,
      value: { blockedReason: null },
    });
  });

  it('rechaza lo que no es texto o pasa del largo', () => {
    expect(validateTaskPatch({ blockedReason: 3 }).ok).toBe(false);
    expect(validateTaskPatch({ blockedReason: 'x'.repeat(201) }).ok).toBe(
      false,
    );
  });
});

describe('validateTaskComment', () => {
  it('pide texto, lo recorta y respeta el largo', () => {
    expect(validateTaskComment({ text: ' Hola ' })).toEqual({
      ok: true,
      value: { text: 'Hola' },
    });
    expect(validateTaskComment({ text: '  ' }).ok).toBe(false);
    expect(validateTaskComment({}).ok).toBe(false);
    expect(validateTaskComment(null).ok).toBe(false);
    const max = 'x'.repeat(MAX_TASK_COMMENT_LENGTH);
    expect(validateTaskComment({ text: max }).ok).toBe(true);
    expect(validateTaskComment({ text: `${max}x` }).ok).toBe(false);
    // El mismo tope que en un documento.
    expect(MAX_TASK_COMMENT_LENGTH).toBe(2000);
  });
});

describe('isQueueableTaskPatch', () => {
  it('acepta estado, título, descripción, fecha y bloqueo, juntos o por separado', () => {
    for (const patch of [
      { done: true },
      { status: 'doing' as const },
      { title: 'Otro' },
      { description: null },
      { dueDate: null },
      { blockedReason: 'Falta el acta' },
      { status: 'done' as const, title: 'Otro' },
    ]) {
      expect(isQueueableTaskPatch(patch), JSON.stringify(patch)).toBe(true);
    }
  });

  it('rechaza lo que toca a otra persona, otro documento o las etiquetas, y lo vacío', () => {
    for (const patch of [
      {},
      { assigneeId: 'r2' },
      { documentId: 'doc' },
      { blockId: 'b-1' },
      { labelIds: ['l1'] },
      { title: 'Otro', labelIds: [] },
    ]) {
      expect(isQueueableTaskPatch(patch), JSON.stringify(patch)).toBe(false);
    }
  });

  it('un campo en undefined no cuenta', () => {
    expect(isQueueableTaskPatch({ title: 'Otro', assigneeId: undefined })).toBe(
      true,
    );
  });
});

describe('applyTaskPatch', () => {
  const NOW = '2026-12-12T10:00:00.000Z';

  it('marcar hecha pone el estado y la fecha de cierre; reabrirla la quita', () => {
    const done = applyTaskPatch(task(), { done: true }, NOW);
    expect(done).toMatchObject({ status: 'done', doneAt: NOW });
    const reopened = applyTaskPatch(done, { done: false }, NOW);
    expect(reopened).toMatchObject({ status: 'todo', doneAt: null });
  });

  it('volver a marcarla hecha conserva su fecha de cierre', () => {
    const closed = task({ status: 'done', doneAt: '2026-11-30T09:00:00.000Z' });
    expect(applyTaskPatch(closed, { status: 'done' }, NOW).doneAt).toBe(
      '2026-11-30T09:00:00.000Z',
    );
  });

  it('cambia título, fecha, bloqueo y descripción (con su texto plano)', () => {
    const description = {
      type: 'doc' as const,
      content: [
        {
          type: 'paragraph' as const,
          content: [{ type: 'text' as const, text: 'Hola' }],
        },
      ],
    };
    const changed = applyTaskPatch(
      task(),
      {
        title: 'Nuevo',
        dueDate: null,
        blockedReason: 'Falta algo',
        description,
      },
      NOW,
    );
    expect(changed).toMatchObject({
      title: 'Nuevo',
      dueDate: null,
      blockedReason: 'Falta algo',
      description,
      descriptionText: 'Hola',
    });
    expect(applyTaskPatch(changed, { description: null }, NOW)).toMatchObject({
      description: null,
      descriptionText: '',
    });
  });

  it('no toca la original ni lo que el cambio no menciona, ni sube la versión', () => {
    const original = task({ version: 4 });
    const next = applyTaskPatch(original, { title: 'Nuevo' }, NOW);
    expect(original.title).toBe('Hacer algo');
    expect(next).toMatchObject({
      assigneeId: 'r1',
      version: 4,
      status: 'todo',
    });
  });

  it('ignora lo que no es de la cola (asignar, etiquetas)', () => {
    const next = applyTaskPatch(
      task(),
      { assigneeId: 'r9', labelIds: ['l1'] },
      NOW,
    );
    expect(next).toEqual(task());
  });
});
