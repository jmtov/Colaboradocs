// @vitest-environment happy-dom

import type { NewTask, Task, TaskPatch } from '@colaboradocs/review-core';
import {
  OverlayProvider,
  ReviewProvider,
  useOverlay,
} from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TaskFormSheet from './TaskFormSheet';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

const task: Task = {
  id: 't',
  title: 'Escribir',
  description: null,
  descriptionText: '',
  documentId: null,
  documentTitle: null,
  blockId: null,
  assigneeId: 'r2',
  assigneeName: 'Luis',
  assigneeAvatarAt: null,
  assigneeMunicipality: null,
  dueDate: '2099-01-01',
  doneAt: null,
  status: 'todo',
  labels: [],
  blockedReason: null,
  createdById: 'r1',
  createdByName: 'Ana',
  createdAt: '2026-11-01T10:00:00.000Z',
  version: 1,
};

let result: unknown = 'sin resultado';
// Lo que la hoja entrega a `onSave`, y lo que ese guardado responde (para probar el fallo).
let saved: unknown;
let saveOutcome: { ok: boolean; message?: string } = { ok: true };

function Launcher(props: { editing: boolean }) {
  const overlay = useOverlay();
  return (
    <button
      type="button"
      id="open"
      onClick={async () => {
        result = await overlay.sheet(TaskFormSheet, {
          task: props.editing ? task : undefined,
          documents: [
            { id: 'd1', title: 'Plan' } as never,
            { id: 'd2', title: 'Acta' } as never,
          ],
          people: [
            { id: 'r1', name: 'Ana', municipality: null },
            { id: 'r2', name: 'Luis', municipality: null },
          ],
          meId: 'r1',
          today: '2026-12-10',
          onSave: async (value: NewTask | TaskPatch) => {
            saved = value;
            return saveOutcome;
          },
        });
      }}
    >
      abrir
    </button>
  );
}

async function open(editing: boolean) {
  result = 'sin resultado';
  saved = undefined;
  saveOutcome = { ok: true };
  // La hoja pregunta quién mira (para ofrecer «Nueva etiqueta» solo a quien puede): una persona común.
  localStorage.setItem(
    'review:session',
    JSON.stringify({
      token: 't',
      reviewer: { id: 'r1', name: 'Ana', isAdmin: false, municipality: null },
    }),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('[]', { status: 200 })),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <OverlayProvider>
              <Launcher editing={editing} />
            </OverlayProvider>
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  (host.querySelector('#open') as HTMLElement).click();
  await wait();
}

const dialogs = () => [...document.body.querySelectorAll('dialog[open]')];
const topDialog = () => dialogs().at(-1) as HTMLElement;
// en una fila de elegir, el botón se busca por su valor: el rótulo va delante
const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll('button')].find((b) =>
    (b.querySelector('[data-part="select-row-value"]') ?? b).textContent
      ?.trim()
      .startsWith(text),
  ) as HTMLButtonElement;

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('TaskFormSheet: elegir en hojas', () => {
  it('el campo se llama «Título» y «Documento» va al final del grupo', async () => {
    await open(false);
    const labels = [
      ...topDialog().querySelectorAll('[data-part="field-row-label"]'),
    ].map((item) => item.textContent?.trim());
    expect(labels[0]).toBe('Título');
    expect(labels.at(-1)).toBe('Documento');
  });

  it('«Responsable» abre una hoja; elegir «Nadie» deja la tarea sin asignar', async () => {
    await open(true);
    button(topDialog(), 'Luis').click();
    await wait();
    expect(dialogs().length).toBeGreaterThan(1);
    button(topDialog(), 'Nadie').click();
    await wait(300);
    button(topDialog(), 'Guardar').click();
    await wait(300);
    expect(saved).toEqual({ assigneeId: null });
  });

  it('«Documento» es una hoja, no un <select>; lo elegido se envía al crear', async () => {
    await open(false);
    expect(topDialog().querySelector('select')).toBeNull();
    const input = topDialog().querySelector('input') as HTMLInputElement;
    input.value = 'Algo';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const date = topDialog().querySelector(
      'input[type="date"]',
    ) as HTMLInputElement;
    date.value = '2099-02-02';
    date.dispatchEvent(new Event('input', { bubbles: true }));
    button(topDialog(), 'Ninguno').click();
    await wait();
    button(topDialog(), 'Acta').click();
    await wait(300);
    button(topDialog(), 'Crear tarea').click();
    await wait(300);
    expect(saved).toMatchObject({ title: 'Algo', documentId: 'd2' });
  });

  it('sin nada elegido, el valor se marca como vacío (luce como placeholder); elegido, no', async () => {
    await open(false);
    const picks = () => [
      ...topDialog().querySelectorAll<HTMLButtonElement>(
        'button[aria-haspopup="dialog"]',
      ),
    ];
    expect(
      picks().map((b) => b.querySelector('[data-empty]') !== null),
    ).toEqual([false, true]);
    button(topDialog(), 'Ninguno').click();
    await wait();
    button(topDialog(), 'Acta').click();
    await wait(300);
    expect(
      picks().map((b) => b.querySelector('[data-empty]') !== null),
    ).toEqual([false, false]);
  });
});

describe('TaskFormSheet: guardar', () => {
  const press = (text: string) => button(topDialog(), text).click();
  const typeTitle = (value: string) => {
    const input = topDialog().querySelector('input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('el botón nunca se deshabilita: sin título marca ese campo en rojo y dice qué falta, sin guardar ni cerrar', async () => {
    await open(false);
    expect(button(topDialog(), 'Crear tarea').disabled).toBe(false);
    press('Crear tarea');
    await wait(100);
    expect(saved).toBeUndefined();
    const row = topDialog().querySelector('[data-invalid]');
    expect(row?.textContent).toContain('Escribe el título de la tarea.');
    expect(row?.querySelector('input')?.getAttribute('aria-invalid')).toBe(
      'true',
    );
    // El cursor queda en el campo con error.
    expect(document.activeElement).toBe(row?.querySelector('input'));
    expect(result).toBe('sin resultado');
    expect(dialogs()).toHaveLength(1);
    // Escribir quita el aviso de ese campo.
    typeTitle('Algo');
    await wait();
    expect(topDialog().querySelector('[data-invalid]')).toBeNull();
  });

  it('sin fecha ni responsable se puede guardar; cierra solo cuando se guardó', async () => {
    await open(false);
    typeTitle('Algo');
    press('Crear tarea');
    await wait(300);
    expect(saved).toMatchObject({ title: 'Algo' });
    expect(saved).not.toHaveProperty('dueDate');
    expect(result).toBe(true);
  });

  it('si guardar falla, muestra el motivo y la hoja sigue abierta con lo escrito', async () => {
    await open(false);
    saveOutcome = { ok: false, message: 'Sin conexión con el servidor.' };
    typeTitle('Algo');
    press('Crear tarea');
    await wait(100);
    // Un fallo del guardado va en la caja del formulario, no en un campo.
    expect(topDialog().querySelector('[role="alert"]')?.textContent).toContain(
      'Sin conexión',
    );
    expect(topDialog().querySelector('[data-invalid]')).toBeNull();
    expect(result).toBe('sin resultado');
    expect((topDialog().querySelector('input') as HTMLInputElement).value).toBe(
      'Algo',
    );
    // Reintentar, ya sin el fallo, la cierra.
    saveOutcome = { ok: true };
    press('Crear tarea');
    await wait(300);
    expect(result).toBe(true);
  });
});
