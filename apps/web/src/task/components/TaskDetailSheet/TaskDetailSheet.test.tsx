// @vitest-environment happy-dom
import type { Task } from '@colaboradocs/review-core';
import { OverlayProvider, useOverlay } from '@colaboradocs/review-ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TaskDetailSheet from './TaskDetailSheet';

// El detalle pide la imagen de quien tiene la tarea; aquí no hay sesión ni servidor.
vi.mock('@colaboradocs/review-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@colaboradocs/review-ui')>()),
  useReview: () => ({
    peopleAvatars: { urlFor: () => null },
    downloads: { has: () => false, busy: () => false },
    snapshot: () => null,
    session: () => null,
    tasks: {
      listComments: async () => [],
      pendingComments: () => [],
      revision: () => 0,
      people: () => [],
      loadPeople: async () => undefined,
    },
  }),
  useSnackbar: () => ({ success: () => undefined, error: () => undefined }),
}));

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

const task = (labels: Task['labels']): Task => ({
  id: 't',
  title: 'Escribir',
  description: null,
  descriptionText: '',
  documentId: null,
  documentTitle: null,
  blockId: null,
  assigneeId: null,
  assigneeName: null,
  assigneeMunicipality: null,
  assigneeAvatarAt: null,
  dueDate: '2099-01-01',
  doneAt: null,
  status: 'todo',
  labels,
  blockedReason: null,
  createdById: 'r1',
  createdByName: 'Ana',
  createdAt: '2026-11-01T10:00:00.000Z',
  version: 1,
});

const CATALOG = [
  { id: 'a', name: 'Redes', groupId: 'g1' },
  { id: 'b', name: 'Prensa', groupId: 'g1' },
  { id: 'c', name: 'Urgente', groupId: null },
  { id: 'd', name: 'Mapa', groupId: 'g2' },
].map((label) => ({
  ...label,
  description: null,
  icon: null,
  color: null,
}));
const GROUPS = [
  { id: 'g1', name: 'Comunicaciones' },
  { id: 'g2', name: 'Territorio' },
];

async function open(labels: Task['labels']) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  function Launcher() {
    const overlay = useOverlay();
    return (
      <button
        type="button"
        id="open"
        onClick={() =>
          void overlay.sheet(TaskDetailSheet, {
            task: task(labels),
            catalog: CATALOG,
            groups: GROUPS,
            canEdit: false,
          })
        }
      >
        abrir
      </button>
    );
  }
  disposers.push(
    render(
      () => (
        <OverlayProvider>
          <Launcher />
        </OverlayProvider>
      ),
      host,
    ),
  );
  (host.querySelector('#open') as HTMLElement).click();
  await wait();
  const rows = [...document.body.querySelectorAll('dialog[open] dl dt')].map(
    (dt) => [dt.textContent, dt.nextElementSibling?.textContent],
  );
  return rows;
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('TaskDetailSheet: etiquetas por grupo', () => {
  it('una fila por grupo (nombre a la izquierda, etiquetas a la derecha), en el orden de los grupos; sin grupo, «Etiquetas» al final', async () => {
    const rows = await open([
      { id: 'c', name: 'Urgente' },
      { id: 'd', name: 'Mapa' },
      { id: 'b', name: 'Prensa' },
      { id: 'a', name: 'Redes' },
    ]);
    expect(rows.slice(-3)).toEqual([
      ['Comunicaciones', 'Prensa, Redes'],
      ['Territorio', 'Mapa'],
      ['Etiquetas', 'Urgente'],
    ]);
  });

  it('sin etiquetas no hay fila', async () => {
    const rows = await open([]);
    expect(rows.map((row) => row[0])).not.toContain('Etiquetas');
    expect(rows.map((row) => row[0])).not.toContain('Comunicaciones');
  });
});
