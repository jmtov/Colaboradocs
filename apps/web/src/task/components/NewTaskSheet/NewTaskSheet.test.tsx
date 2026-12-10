// @vitest-environment happy-dom
import type { Task } from '@colaboradocs/review-core';
import { OverlayProvider, useOverlay } from '@colaboradocs/review-ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import NewTaskSheet from './NewTaskSheet';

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
  createdById: 'r1',
  createdByName: 'Ana',
  createdAt: '2026-11-01T10:00:00.000Z',
};

let result: unknown = 'sin resultado';

function Launcher(props: { editing: boolean }) {
  const overlay = useOverlay();
  return (
    <button
      type="button"
      id="open"
      onClick={async () => {
        result = await overlay.sheet(NewTaskSheet, {
          task: props.editing ? task : undefined,
          documents: [
            { id: 'd1', title: 'Plan' } as never,
            { id: 'd2', title: 'Acta' } as never,
          ],
          people: [
            { id: 'r1', name: 'Ana', municipality: null },
            { id: 'r2', name: 'Luis', municipality: null },
          ],
          labels: [],
          groups: [],
          meId: 'r1',
          today: '2026-12-10',
        });
      }}
    >
      abrir
    </button>
  );
}

async function open(editing: boolean) {
  result = 'sin resultado';
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <OverlayProvider>
          <Launcher editing={editing} />
        </OverlayProvider>
      ),
      host,
    ),
  );
  (host.querySelector('#open') as HTMLElement).click();
  await wait();
}

const dialogs = () => [...document.body.querySelectorAll('dialog[open]')];
const topDialog = () => dialogs().at(-1) as HTMLElement;
const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll('button')].find((b) =>
    b.textContent?.trim().startsWith(text),
  ) as HTMLButtonElement;

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('NewTaskSheet: elegir en hojas', () => {
  it('el campo se llama «Título» y «Documento» va al final del grupo', async () => {
    await open(false);
    const labels = [
      ...topDialog().querySelectorAll('label > span:first-child'),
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
    expect(result).toEqual({ assigneeId: null });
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
    expect(result).toMatchObject({ title: 'Algo', documentId: 'd2' });
  });

  it('sin nada elegido, el valor se marca como vacío (luce como placeholder); elegido, no', async () => {
    await open(false);
    const picks = () => [
      ...topDialog().querySelectorAll<HTMLButtonElement>(
        'button[aria-haspopup="dialog"]',
      ),
    ];
    expect(picks().map((b) => b.hasAttribute('data-empty'))).toEqual([
      false,
      true,
    ]);
    button(topDialog(), 'Ninguno').click();
    await wait();
    button(topDialog(), 'Acta').click();
    await wait(300);
    expect(picks().map((b) => b.hasAttribute('data-empty'))).toEqual([
      false,
      false,
    ]);
  });
});
