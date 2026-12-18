// @vitest-environment happy-dom

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentContent } from '@colaboradocs/review-core';
import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import type { Editor } from '@tiptap/core';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildProse } from '@/document/prose/buildProse';
import { menuItem, menuTriggers } from '@/shared/test/openMenus';
import { pickOption, visibleText } from '@/shared/test/pickOption';
import EditorPage from './EditorPage';

const admin = { id: 'r1', name: 'Ana', isAdmin: true, municipality: null };
const member = { id: 'r2', name: 'Luis', isAdmin: false, municipality: null };
const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

const PUBLISHED: DocumentContent = {
  id: 'doc',
  title: 'Mi documento',
  version: '1.0',
  updated: '2026-01-01',
  sources: [],
  sections: [
    {
      id: 'uno',
      num: '1',
      title: 'Primera',
      status: 'listo',
      html: '<p>Hola</p><p>Mundo</p>',
    },
  ],
};

const blockId = (html: string, index: number) =>
  [
    ...buildProse(html, {
      sectionId: 'uno',
      reviewable: true,
    }).querySelectorAll('[data-block-id]'),
  ][index]?.getAttribute('data-block-id') ?? '';

/** Dos secciones numeradas y un anexo, para ver dónde cae una sección nueva. */
const WITH_ANNEX: DocumentContent = {
  ...PUBLISHED,
  sections: [
    ...PUBLISHED.sections,
    {
      id: 'dos',
      num: '2',
      title: 'Segunda',
      status: 'borrador',
      html: '<p>B</p>',
    },
    {
      id: 'glosario',
      num: 'A',
      title: 'Glosario',
      status: 'listo',
      html: '<dl><dt>X</dt><dd>Y</dd></dl>',
    },
  ],
};

const NOTE_HTML =
  '<p><strong>Para qué sirve.</strong> Explica <strong>todo</strong>.</p><p>Hola</p>';

/** Una sección con nota y un glosario con enlaces (uno huérfano). */
const WITH_NOTE_AND_GLOSSARY: DocumentContent = {
  ...PUBLISHED,
  glossaryTerms: { quórum: 'Quórum', 'qué era': 'Viejo' },
  sections: [
    { ...(PUBLISHED.sections[0] as object), html: NOTE_HTML },
    {
      id: 'glosario',
      num: 'A',
      title: 'Glosario',
      status: 'listo',
      html: '<dl><dt>Quórum</dt><dd>Mínimo.</dd><dt>AMO</dt><dd>Área.</dd></dl>',
    },
  ] as DocumentContent['sections'],
};

type Calls = {
  puts: { expectedRevision: number; content: DocumentContent }[];
  publishes: { expectedRevision: number; force?: boolean }[];
  discards: number;
  /** Las tareas que se crearon. */
  newTasks: Record<string, unknown>[];
  /** Los cambios a tareas: la ruta y lo que se envió. */
  taskPatches: { url: string; body: Record<string, unknown> }[];
  /** Las listas de editores que se guardaron. */
  editors: { personIds: string[]; labelIds: string[] }[];
};

type Options = {
  me?: typeof admin;
  draft?: { content: DocumentContent; revision: number; stale?: boolean };
  putStatus?: number;
  /** El documento publicado, si no es el de siempre. */
  published?: DocumentContent;
  /** Demora del guardado, para escribir mientras se guarda. */
  putDelay?: number;
  publishResults?: ('ok' | 'draft_stale')[];
  comments?: object[];
  /** Las personas del espacio (para mencionar). */
  reviewers?: Record<string, { name: string; municipality: string | null }>;
  /** Las tareas del documento y las personas a quienes asignar. */
  tasks?: object[];
  people?: { id: string; name: string; municipality: string | null }[];
  /** El documento no existe publicado (uno nuevo, solo borrador). */
  unpublished?: boolean;
  /** Lo que el servidor dice que puede quien mira (por omisión, nada). */
  canEdit?: boolean;
  canManage?: boolean;
};

/** Una API simulada: lleva la cuenta de lo que se guardó, publicó y descartó. */
function fakeApi(options: Options = {}) {
  const calls: Calls = {
    puts: [],
    publishes: [],
    discards: 0,
    newTasks: [],
    taskPatches: [],
    editors: [],
  };
  let revision = options.draft?.revision ?? 0;
  const publishResults = [...(options.publishResults ?? ['ok'])];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url === '/api/documents') return json([]);
      if (url === '/api/documents/doc/review') {
        return json({
          me: options.me ?? admin,
          comments: options.comments ?? [],
          approvals: [],
          reviewers: options.reviewers ?? {},
        });
      }
      if (url === '/api/documents/doc/access') {
        if (options.unpublished) return json({ error: 'not_found' }, 404);
        return json({
          canEdit: options.canEdit ?? false,
          canManage: options.canManage ?? false,
          createdBy: { id: 'r1', name: 'Ana' },
          createdAt: '2026-01-01T10:00:00Z',
          updatedBy: { id: 'r2', name: 'Luis' },
          updatedAt: '2026-01-02T10:00:00Z',
          editors: { people: [], labelIds: [] },
        });
      }
      if (url === '/api/admin/documents/doc/editors' && method === 'PUT') {
        calls.editors.push(JSON.parse(String(init?.body)));
        return new Response(null, { status: 204 });
      }
      if (url === '/api/tasks?document=doc') return json(options.tasks ?? []);
      if (url === '/api/tasks/people') return json(options.people ?? []);
      if (url.startsWith('/api/tasks/') && method === 'PATCH') {
        calls.taskPatches.push({ url, body: JSON.parse(String(init?.body)) });
        return json({});
      }
      if (url === '/api/tasks' && method === 'POST') {
        calls.newTasks.push(JSON.parse(String(init?.body)));
        return json({}, 201);
      }
      if (url === '/api/documents/doc/content') {
        if (options.unpublished) return json({ error: 'not_found' }, 404);
        return json(options.published ?? PUBLISHED);
      }
      if (url === '/api/admin/documents/doc/draft') {
        if (method === 'GET') {
          return options.draft
            ? json({
                ...options.draft,
                stale: options.draft.stale ?? false,
                updatedAt: '2026-01-02',
                updatedBy: null,
                baseUpdatedAt: '2026-01-01',
              })
            : json({ error: 'not_found' }, 404);
        }
        if (method === 'PUT') {
          if (options.putStatus === 409) {
            return json({ error: 'conflict' }, 409);
          }
          calls.puts.push(JSON.parse(String(init?.body)));
          if (options.putDelay) await wait(options.putDelay);
          revision += 1;
          return json({
            revision,
            updatedAt: '2026-01-02',
            updatedBy: null,
            baseUpdatedAt: '2026-01-01',
            stale: false,
          });
        }
        if (method === 'DELETE') {
          calls.discards += 1;
          return new Response(null, { status: 204 });
        }
      }
      if (url === '/api/admin/documents/doc/publish' && method === 'POST') {
        calls.publishes.push(JSON.parse(String(init?.body)));
        return publishResults.shift() === 'draft_stale'
          ? json({ error: 'draft_stale' }, 409)
          : json({ created: false });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider documentId="doc">
            <EditorPage id="doc" name="Espacio" />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  return host;
}

/** El editor del documento (hay uno solo). */
async function editorOf(host: HTMLElement): Promise<Editor> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const element = host.querySelector('.ProseMirror') as
      | (HTMLElement & { editor?: Editor })
      | null;
    if (element?.editor) return element.editor;
    await wait(50);
  }
  throw new Error('falta el editor');
}

const inputs = (host: ParentNode, label: string) =>
  [...host.querySelectorAll('label')]
    .filter((item) => item.textContent?.trim().startsWith(label))
    .map((item) => item.querySelector('input, textarea') as HTMLInputElement);

function write(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** La fila de un grupo que abre una hoja: es un botón entero, con su etiqueta y su valor. */
const pickRow = (root: ParentNode, label: string): HTMLButtonElement => {
  const found = [
    ...root.querySelectorAll<HTMLButtonElement>(
      'button[aria-haspopup="dialog"]',
    ),
  ].find((item) => item.textContent?.trim().startsWith(label));
  if (found) return found;
  throw new Error(`falta la fila «${label}»`);
};

/** El estado del borrador vive en el menú «⋯»: la descripción de «Guardar borrador». */
function saveStatus(host: HTMLElement): string | undefined {
  return menuItem('Guardar borrador', host)
    ?.querySelector('[data-part="menu-item-description"]')
    ?.textContent?.trim();
}

/** Hay punto de atención sobre el botón «⋯» (la lib lo marca con `data-part`). */
const attentionDot = (host: HTMLElement) =>
  host.querySelector('[data-part="attention-dot"] > [aria-hidden="true"]');

/** El último botón con ese texto (o nombre, si es solo ícono) exacto: las hojas se montan después de la página. */
const button = (root: ParentNode, text: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')]
    .filter(
      (item) =>
        !item.closest('[data-part="menu"]') &&
        (item.getAttribute('aria-label') ?? item.textContent)?.trim() === text,
    )
    .at(-1);
  // Puede estar en un menú: su contenido se monta al abrirse.
  const item = found ?? menuItem(text, root);
  if (item) return item;
  throw new Error(`falta el botón «${text}»`);
};

/** Pone el cursor al final del bloque que tiene ese texto. */
function cursorAtEndOf(editor: Editor, text: string) {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (node.isTextblock && node.textContent === text) {
      found = pos + node.nodeSize - 1;
    }
  });
  if (found < 0) throw new Error(`no hay un bloque «${text}»`);
  editor.commands.focus(found);
}

/** Escribe al final de un bloque. */
function typeAtEndOf(editor: Editor, text: string, extra: string) {
  cursorAtEndOf(editor, text);
  editor.commands.insertContent(extra);
}

/** Los títulos del documento, sin el botón de ajustes que lleva cada uno. */
const titles = (host: HTMLElement) =>
  [...host.querySelectorAll('.ProseMirror h2')].map((item) =>
    [...item.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent)
      .join(''),
  );

/** Abre los ajustes de una sección desde el botón de su título (el sheet queda en `document.body`). */
async function openSettings(host: HTMLElement, sectionId: string) {
  const trigger = host.querySelector(
    `[data-section-settings="${sectionId}"]`,
  ) as HTMLButtonElement | null;
  if (!trigger) throw new Error(`falta el botón de ajustes de «${sectionId}»`);
  trigger.click();
  await wait(300);
}

// Los campos de una hoja: la página (`main`) tiene los suyos a la vista (título, descripción, tipo).
const sheetInputs = (label: string) =>
  inputs(document.body, label).filter((item) => !item.closest('main'));

beforeEach(() => {
  window.history.replaceState(null, '', '/d/doc/editar');
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: admin }),
  );
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('EditorPage', () => {
  it('sin borrador parte de lo publicado y no hay nada que guardar ni publicar', async () => {
    fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    expect(host.textContent).toContain('Mi documento');
    // el glosario no está en el editor: va debajo, con su propia lista
    expect(titles(host)).toEqual(['Primera']);
    expect(editor.getText()).toContain('Hola');
    expect(saveStatus(host)).toBe('Sin cambios');
    expect(button(host, 'Guardar borrador').disabled).toBe(true);
    expect(button(host, 'Publicar…').disabled).toBe(true);
  });

  it('con borrador parte del borrador', async () => {
    fakeApi({
      draft: {
        revision: 3,
        content: {
          ...PUBLISHED,
          sections: [
            {
              ...(PUBLISHED.sections[0] as object),
              html: '<p>Del borrador</p>',
            },
          ],
        } as DocumentContent,
      },
    });
    const host = mount();
    const editor = await editorOf(host);
    expect(editor.getText()).toContain('Del borrador');
    expect(saveStatus(host)).toBe('Borrador guardado');
  });

  it('escribir marca cambios sin guardar; guardar manda la revisión y limpia el aviso', async () => {
    const calls = fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Mundo', ' nuevo');
    await wait(20);
    expect(saveStatus(host)).toBe('Cambios sin guardar');

    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts).toHaveLength(1);
    expect(calls.puts[0]?.expectedRevision).toBe(0);
    expect(calls.puts[0]?.content.sections[0]?.html).toBe(
      '<p>Hola</p><p>Mundo nuevo</p>',
    );
    expect(saveStatus(host)).toBe('Borrador guardado');

    typeAtEndOf(editor, 'Hola', ' otra vez');
    await wait(20);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[1]?.expectedRevision).toBe(1);
  });

  it('escribir no vuelve a crear el editor', async () => {
    fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Hola', '!');
    await wait(20);
    typeAtEndOf(editor, 'Hola!', '!');
    await wait(20);
    expect((await editorOf(host)) === editor).toBe(true);
    expect(editor.getText()).toContain('Hola!!');
  });

  it('el punto del botón «⋯» avisa de cambios sin guardar: no aparece sin cambios ni al guardar', async () => {
    fakeApi({ putDelay: 300 });
    const host = mount();
    const editor = await editorOf(host);
    expect(attentionDot(host)).toBeNull();

    typeAtEndOf(editor, 'Hola', ' punto');
    await wait(20);
    expect(attentionDot(host)).not.toBeNull();

    button(host, 'Guardar borrador').click();
    await wait(50);
    // Guardando: el estado ya es «Guardando…», no hay nada pendiente que ver.
    expect(attentionDot(host)).toBeNull();
    await wait(500);
    expect(attentionDot(host)).toBeNull();
    expect(saveStatus(host)).toBe('Borrador guardado');
  });

  it('lo que se escribe mientras se guarda sigue pendiente y no se pierde', async () => {
    const calls = fakeApi({ putDelay: 300 });
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Hola', ' primero');
    await wait(20);
    button(host, 'Guardar borrador').click();
    await wait(50);
    typeAtEndOf(editor, 'Hola primero', ' segundo');
    await wait(500);
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    button(host, 'Guardar borrador').click();
    await wait(500);
    expect(calls.puts.map((put) => put.content.sections[0]?.html)).toEqual([
      '<p>Hola primero</p><p>Mundo</p>',
      '<p>Hola primero segundo</p><p>Mundo</p>',
    ]);
    expect(saveStatus(host)).toBe('Borrador guardado');
  });

  it('el título se edita en el documento y se guarda', async () => {
    const calls = fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Primera', ', corregida');
    await wait(20);
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.sections[0]?.title).toBe(
      'Primera, corregida',
    );
    expect(calls.puts[0]?.content.sections[0]?.id).toBe('uno');
  });

  it('el botón del título abre los ajustes de esa sección y aplica estado y descripción', async () => {
    const calls = fakeApi({ published: WITH_ANNEX });
    const host = mount();
    await editorOf(host);
    await openSettings(host, 'dos');
    expect(document.body.textContent).toContain('Sección 2');
    await pickOption('Estado', 'Listo');
    write(sheetInputs('Descripción')[0] as HTMLInputElement, 'Qué hay aquí');
    button(document.body, 'Aplicar').click();
    await wait(300);
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    button(host, 'Guardar borrador').click();
    await wait();
    const saved = calls.puts[0]?.content.sections;
    expect(saved?.[0]?.status).toBe('listo');
    expect(saved?.[0]?.description).toBeUndefined();
    expect(saved?.[1]).toMatchObject({
      id: 'dos',
      status: 'listo',
      description: 'Qué hay aquí',
    });
  });

  it('cancelar los ajustes no cambia nada', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    await openSettings(host, 'uno');
    write(sheetInputs('Descripción')[0] as HTMLInputElement, 'algo');
    button(document.body, 'Cancelar').click();
    await wait(300);
    expect(saveStatus(host)).toBe('Sin cambios');
  });

  it('dejar la descripción vacía otra vez no cuenta como un cambio', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    await openSettings(host, 'uno');
    write(sheetInputs('Descripción')[0] as HTMLInputElement, 'algo');
    button(document.body, 'Aplicar').click();
    await wait(300);
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    await openSettings(host, 'uno');
    write(sheetInputs('Descripción')[0] as HTMLInputElement, '');
    button(document.body, 'Aplicar').click();
    await wait(300);
    expect(saveStatus(host)).toBe('Sin cambios');
  });

  it('el título, la descripción y el tipo se editan a la vista, antes del contenido, y se guardan', async () => {
    const calls = fakeApi({
      reviewers: {
        r1: { name: 'Ana', municipality: 'La Ceja' },
        r2: { name: 'Luis', municipality: null },
      },
    });
    const host = mount();
    await editorOf(host);
    expect(host.textContent).not.toContain('Editar detalles');
    write(inputs(host, 'Título')[0] as HTMLInputElement, 'Otro título');
    write(inputs(host, 'Descripción')[0] as HTMLInputElement, 'Una línea');
    await pickOption('Tipo', 'Iniciativa', host);
    await wait(100);
    // El responsable es una sola persona, elegida en una hoja: tocarla la elige y cierra.
    pickRow(host, 'Responsable').click();
    await wait(300);
    [
      ...document.body.querySelectorAll<HTMLButtonElement>(
        '[data-part="select-list"] button',
      ),
    ]
      .find((item) => visibleText(item).startsWith('Ana'))
      ?.click();
    await wait(300);
    expect(host.querySelector('h1')?.textContent).toBe('Otro título');
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content).toMatchObject({
      title: 'Otro título',
      description: 'Una línea',
      type: 'initiative',
      owner: 'Ana',
    });
  });

  it('sin título no se puede guardar ni publicar, y el campo dice por qué', async () => {
    fakeApi({});
    const host = mount();
    await editorOf(host);
    write(inputs(host, 'Título')[0] as HTMLInputElement, '  ');
    await wait(100);
    expect(host.textContent).toContain('El título es obligatorio.');
    expect(button(host, 'Publicar…').disabled).toBe(true);
    expect(button(host, 'Guardar borrador').disabled).toBe(true);
    write(inputs(host, 'Título')[0] as HTMLInputElement, 'Con título');
    await wait(100);
    // El mensaje se queda en el DOM mientras se pliega; el aviso (role=alert) es lo que se quita.
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(button(host, 'Publicar…').disabled).toBe(false);
  });

  it('la descripción no pasa de 200 caracteres', async () => {
    fakeApi({});
    const host = mount();
    await editorOf(host);
    const description = inputs(host, 'Descripción')[0] as HTMLInputElement;
    expect(description.maxLength).toBe(200);
    // Una descripción larga que ya venía guardada: el campo avisa y no deja guardar.
    write(description, 'a'.repeat(201));
    await wait(100);
    expect(host.textContent).toContain(
      'La descripción pasa de 200 caracteres.',
    );
    expect(button(host, 'Guardar borrador').disabled).toBe(true);
  });

  it('los participantes de un acta se eligen en una hoja con las personas del espacio', async () => {
    const calls = fakeApi({
      reviewers: {
        r1: { name: 'Ana', municipality: 'La Ceja' },
        r2: { name: 'Luis', municipality: null },
      },
    });
    const host = mount();
    await editorOf(host);
    await pickOption('Tipo', 'Acta', host);
    await wait(100);
    pickRow(host, 'Participantes').click();
    await wait(300);
    const luis = [...document.body.querySelectorAll('dialog[open] label')].find(
      (item) => visibleText(item).startsWith('Luis'),
    );
    luis?.querySelector('input')?.click();
    await wait(50);
    button(document.body, 'Aplicar').click();
    await wait(300);
    button(host, 'Guardar borrador').click();
    await wait();
    const saved = calls.puts[0]?.content;
    expect(saved?.type).toBe('minutes');
    expect(saved?.attendees).toBe('Luis');
  });

  it('en la hoja de participantes parten elegidas las personas de las que habla el documento', async () => {
    const calls = fakeApi({
      published: { ...PUBLISHED, peopleTerms: { ana: 'Ana' } },
      reviewers: {
        r1: { name: 'Ana', municipality: 'La Ceja' },
        r2: { name: 'Luis', municipality: null },
      },
    });
    const host = mount();
    await editorOf(host);
    await pickOption('Tipo', 'Acta', host);
    await wait(100);
    pickRow(host, 'Participantes').click();
    await wait(300);
    const checked = [
      ...document.body.querySelectorAll<HTMLElement>('dialog[open] label'),
    ]
      .filter((item) => item.querySelector<HTMLInputElement>('input')?.checked)
      .map((item) => item.textContent);
    expect(checked.join(' ')).toContain('Ana');
    expect(checked.join(' ')).not.toContain('Luis');
    expect(document.body.textContent).toContain('En el documento');
    button(document.body, 'Aplicar').click();
    await wait(300);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.attendees).toBe('Ana');
  });

  it('los detalles quedan antes del contenido del documento', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    const title = inputs(host, 'Título')[0] as HTMLElement;
    const text = host.querySelector('[contenteditable]') as HTMLElement;
    expect(
      title.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('los datos van en dos grupos, y la ayuda de la fecha sigue al tipo', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    /** La caja (con su ayuda) donde está la fila con esa etiqueta. */
    const rowLabels = '[data-part="field-row-label"]';
    const group = (label: string) => {
      const found = [...host.querySelectorAll(rowLabels)]
        .find((item) => item.textContent === label)
        ?.closest('[data-part="group"]');
      if (!found) throw new Error(`falta la fila «${label}»`);
      return found;
    };
    const labels = (label: string) =>
      [...group(label).querySelectorAll(rowLabels)].map(
        (item) => item.textContent,
      );
    expect(labels('Título')).toEqual(['Título', 'Descripción']);
    expect(labels('Tipo')).toEqual(['Tipo', 'Fecha']);
    // Sin rótulo propio: los nombra el título «Datos».
    expect(
      group('Título').querySelector('[data-part="group-title"]'),
    ).toBeNull();
    expect(group('Tipo').querySelector('[data-part="group-title"]')).toBeNull();
    // En singular: es el tipo de un solo documento.
    group('Tipo')
      .querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')
      ?.click();
    await wait(80);
    const options = [
      ...document.querySelectorAll<HTMLButtonElement>(
        'dialog[open] [data-part="select-list"] button',
      ),
    ];
    expect(options.map((item) => item.textContent?.trim())).toEqual([
      'Iniciativa',
      'Acta',
      'Guía',
      'Otro',
    ]);
    options[0]?.click();
    await wait(50);
    expect(
      group('Tipo').querySelector('[data-part="group-hint"]')?.textContent,
    ).toContain('las iniciativas se ordenan por título');
    for (const [label, hint] of [
      ['Acta', 'La fecha de la reunión ordena las actas'],
      ['Guía', 'ordena las guías'],
    ] as const) {
      await pickOption('Tipo', label, host);
      expect(
        group('Tipo').querySelector('[data-part="group-hint"]')?.textContent,
      ).toContain(hint);
    }
    expect(labels('Tipo')).toEqual(['Tipo', 'Fecha']);
  });

  it('«Datos» encabeza los metadatos y «Contenido», la barra y el texto', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    const heading = (text: string) => {
      const found = [...host.querySelectorAll('h2')].find(
        (item) => item.textContent === text,
      );
      if (!found) throw new Error(`falta el título «${text}»`);
      return found;
    };
    const follows = (first: Element, second: Element | null | undefined) =>
      Boolean(
        second &&
          first.compareDocumentPosition(second) &
            Node.DOCUMENT_POSITION_FOLLOWING,
      );
    const title = inputs(host, 'Título')[0];
    const bar = host.querySelector('[role="toolbar"]');
    expect(follows(heading('Datos'), title)).toBe(true);
    expect(follows(title as Element, heading('Contenido'))).toBe(true);
    expect(follows(heading('Contenido'), bar)).toBe(true);
    expect(host.querySelector('nav')?.textContent).toMatch(/^Contenido/);
  });

  it('la barra y la pestaña llevan el título del documento, y al salir vuelve el del espacio', async () => {
    document.title = 'Espacio';
    fakeApi();
    const host = mount();
    await editorOf(host);
    expect(host.querySelector('header')?.textContent).toContain(
      PUBLISHED.title,
    );
    expect(document.title).toBe(`${PUBLISHED.title} · Editando`);
    disposers.pop()?.();
    expect(document.title).toBe('Espacio');
  });

  it('la bibliografía se edita: agregar fuentes, escribirlas y guardarlas', async () => {
    const calls = fakeApi();
    const host = mount();
    await editorOf(host);
    expect(host.textContent).toContain('Bibliografía');
    button(host, 'Agregar fuente').click();
    await wait(300);
    write(sheetInputs('Referencia')[0] as HTMLInputElement, 'Ostrom, 1990');
    write(sheetInputs('Enlace')[0] as HTMLInputElement, 'https://example.org');
    button(document.body, 'Aplicar').click();
    await wait(300);
    expect(host.textContent).toContain('Ostrom, 1990');
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.sources).toEqual([
      { label: 'Ostrom, 1990', url: 'https://example.org' },
    ]);
  });

  it('solo la última fuente se puede quitar desde su hoja', async () => {
    const published: DocumentContent = {
      ...PUBLISHED,
      sources: [
        { label: 'A', url: '' },
        { label: 'B', url: '' },
      ],
    };
    fakeApi({ published });
    const host = mount();
    await editorOf(host);
    button(host, 'Editar fuente 1').click();
    await wait(300);
    expect(document.body.textContent).not.toContain('Quitar fuente');
  });

  it('quitar la última fuente avisa si el texto la cita', async () => {
    const published: DocumentContent = {
      ...PUBLISHED,
      sources: [
        { label: 'A', url: '' },
        { label: 'B', url: '' },
      ],
      sections: [
        {
          ...(PUBLISHED.sections[0] as DocumentContent['sections'][number]),
          html: '<p>Dato <em>[1, 2]</em>.</p>',
        },
      ],
    };
    const calls = fakeApi({ published });
    const host = mount();
    await editorOf(host);
    button(host, 'Editar fuente 2').click();
    await wait(300);
    button(document.body, 'Quitar fuente').click();
    await wait(300);
    expect(document.body.textContent).toContain('1 cita');
    expect(document.body.textContent).toContain('[2]');
    button(document.body, 'Quitar').click();
    await wait(20);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.sources).toEqual([{ label: 'A', url: '' }]);
  });

  it('«Bibliografía» en el índice lleva a la lista', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    const outline = host.querySelector('nav') as HTMLElement;
    button(outline, '0Bibliografía').click();
    await wait(20);
    expect(document.activeElement?.textContent).toBe('Agregar fuente');
  });

  it('el índice muestra las secciones y al tocar una lleva el cursor ahí', async () => {
    fakeApi({ published: WITH_ANNEX });
    const host = mount();
    const editor = await editorOf(host);
    const outline = host.querySelector('nav') as HTMLElement;
    expect(outline.textContent).toContain('Primera');
    expect(outline.textContent).toContain('Glosario');
    button(outline, '2Segunda').click();
    await wait(20);
    expect(editor.state.selection.$from.parent.textContent).toBe('Segunda');
    expect(button(outline, '2Segunda').getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('eliminar una sección pide confirmación y dice qué se pierde', async () => {
    const published: DocumentContent = WITH_ANNEX;
    const blockOfB = [
      ...buildProse('<p>B</p>', {
        sectionId: 'dos',
        reviewable: true,
      }).querySelectorAll('[data-block-id]'),
    ][0]?.getAttribute('data-block-id');
    const comments = [
      {
        id: 'c1',
        blockId: blockOfB,
        parentId: null,
        authorId: 'r2',
        authorName: 'Luis',
        authorMunicipality: null,
        text: 'ojo',
        blockExcerpt: 'B',
        createdAt: '2026-01-01',
        resolved: false,
      },
    ];
    fakeApi({ published, comments });
    const host = mount();
    await editorOf(host);
    await openSettings(host, 'dos');
    button(document.body, 'Eliminar sección').click();
    await wait(300);
    expect(document.body.textContent).toContain('«Segunda»');
    expect(document.body.textContent).toContain('1 comentarios y OK');
    button(document.body, 'Eliminar').click();
    await wait(50);
    expect(titles(host)).toEqual(['Primera']);
  });

  it('con una sola sección no se puede eliminar', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    await openSettings(host, 'uno');
    expect(button(document.body, 'Eliminar sección').disabled).toBe(true);
  });

  it('avisa en vivo qué comentarios se pierden y se quita al deshacer', async () => {
    const original = PUBLISHED.sections[0]?.html ?? '';
    fakeApi({
      comments: [
        {
          id: 'c1',
          blockId: blockId(original, 0),
          parentId: null,
          authorId: 'r2',
          authorName: 'Luis',
          authorMunicipality: null,
          text: 'ojo',
          blockExcerpt: 'Hola',
          createdAt: '2026-01-01',
          resolved: false,
        },
      ],
    });
    const host = mount();
    const editor = await editorOf(host);
    await wait(500);
    expect(host.textContent).not.toContain('pierden');
    typeAtEndOf(editor, 'Hola', ' con muchas palabras nuevas');
    await wait(700);
    expect(host.textContent).toContain(
      'Con estos cambios, 1 bloque pierden 1 comentario y 0 OK',
    );
    editor.commands.undo();
    await wait(700);
    expect(host.textContent).not.toContain('pierden');
  });

  it('avisa si una sección cambia de número y algún texto dice «sección N»', async () => {
    const published: DocumentContent = {
      ...PUBLISHED,
      sections: [
        {
          id: 'uno',
          num: '1',
          title: 'Uno',
          status: 'listo',
          html: '<p>Mira la sección 3.</p>',
        },
        {
          id: 'dos',
          num: '2',
          title: 'Dos',
          status: 'listo',
          html: '<p>B</p>',
        },
        {
          id: 'tres',
          num: '3',
          title: 'Tres',
          status: 'listo',
          html: '<p>C</p>',
        },
      ],
    };
    fakeApi({ published });
    const host = mount();
    await editorOf(host);
    await openSettings(host, 'dos');
    button(document.body, 'Eliminar sección').click();
    await wait(300);
    button(document.body, 'Eliminar').click();
    await wait(700);
    expect(host.textContent).toContain('«Tres» (3 → 2)');
  });

  it('la nota «Para qué sirve» se ve apagada y «Nota» agrega una a la sección actual', async () => {
    const calls = fakeApi({ published: WITH_NOTE_AND_GLOSSARY });
    const host = mount();
    await editorOf(host);
    expect(host.querySelectorAll('[data-note]')).toHaveLength(1);

    const other = fakeApi();
    const second = mount();
    const editor = await editorOf(second);
    expect(second.querySelectorAll('[data-note]')).toHaveLength(0);
    cursorAtEndOf(editor, 'Hola');
    await wait(20);
    button(second, 'Nota').click();
    await wait(20);
    button(second, 'Guardar borrador').click();
    await wait();
    expect(other.puts[0]?.content.sections[0]?.html).toContain(
      '<p><strong>Para qué sirve.</strong> </p><p>Hola</p>',
    );
    expect(calls.puts).toHaveLength(0);
  });

  it('el glosario va fuera del editor: cada término en una lista, y se edita uno a la vez en una hoja', async () => {
    const calls = fakeApi({ published: WITH_NOTE_AND_GLOSSARY });
    const host = mount();
    const editor = await editorOf(host);
    expect(titles(host)).toEqual(['Primera']);
    expect(editor.getText()).not.toContain('Quórum');
    const list = host.querySelector('#glosario-lista') as HTMLElement;
    expect(list.textContent).toContain('Quórum');
    expect(list.textContent).toContain('AMO');
    expect(list.textContent).toContain('quórum'); // cómo aparece en el texto

    button(host, 'Editar AMO').click();
    await wait(300);
    expect((sheetInputs('Término')[0] as HTMLInputElement).value).toBe('AMO');
    write(sheetInputs('Aparece como')[0] as HTMLInputElement, 'AMO, A.M.O.');
    button(document.body, 'Aplicar').click();
    await wait(300);
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.glossaryTerms).toEqual({
      quórum: 'Quórum',
      'qué era': 'Viejo',
      amo: 'AMO',
      'a.m.o.': 'AMO',
    });
    // lo que no se tocó se guarda igual
    expect(calls.puts[0]?.content.sections[1]?.html).toContain(
      '<dt>Quórum</dt>',
    );
  });

  it('un término se cambia, se quita y se agrega; los otros no se tocan', async () => {
    const calls = fakeApi({ published: WITH_NOTE_AND_GLOSSARY });
    const host = mount();
    await editorOf(host);
    button(host, 'Editar AMO').click();
    await wait(300);
    write(sheetInputs('Definición')[0] as HTMLInputElement, 'Otra definición');
    button(document.body, 'Aplicar').click();
    await wait(300);

    button(host, 'Editar Quórum').click();
    await wait(300);
    button(document.body, 'Quitar término').click();
    await wait(300);

    button(host, 'Agregar término').click();
    await wait(300);
    write(sheetInputs('Término')[0] as HTMLInputElement, 'Mayoría');
    write(sheetInputs('Definición')[0] as HTMLInputElement, 'La mitad más uno');
    button(document.body, 'Aplicar').click();
    await wait(300);

    button(host, 'Guardar borrador').click();
    await wait();
    const saved = calls.puts[0]?.content.sections[1]?.html ?? '';
    expect(saved).toContain('<dt>AMO</dt><dd>Otra definición</dd>');
    expect(saved).toContain('<dt>Mayoría</dt><dd>La mitad más uno</dd>');
    expect(saved).not.toContain('Quórum');
    // quitar un término quita sus enlaces
    expect(calls.puts[0]?.content.glossaryTerms).toEqual({
      'qué era': 'Viejo',
    });
  });

  it('un término a medias no se puede aplicar', async () => {
    fakeApi({ published: WITH_NOTE_AND_GLOSSARY });
    const host = mount();
    await editorOf(host);
    button(host, 'Agregar término').click();
    await wait(300);
    write(sheetInputs('Término')[0] as HTMLInputElement, 'Solo término');
    // El botón no se deshabilita: al pulsarlo dice qué falta y la hoja sigue abierta.
    button(document.body, 'Aplicar').click();
    await wait(50);
    expect(document.body.textContent).toContain('Escribe la definición.');
    expect(document.body.textContent).toContain('Agregar un término');
  });

  it('un enlace a un término que ya no existe se ve aparte y se puede quitar', async () => {
    const calls = fakeApi({ published: WITH_NOTE_AND_GLOSSARY });
    const host = mount();
    await editorOf(host);
    expect(host.textContent).toContain('Enlaces sin término');
    expect(host.textContent).toContain('→ Viejo');
    button(host, 'Quitar').click();
    await wait(20);
    expect(host.textContent).not.toContain('Enlaces sin término');
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.glossaryTerms).toEqual({ quórum: 'Quórum' });
  });

  it('si otra persona guardó antes, avisa, no pierde lo escrito y ofrece recargar', async () => {
    fakeApi({ putStatus: 409 });
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Hola', ' mío');
    await wait(20);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'Otra persona guardó',
    );
    expect(saveStatus(host)).toBe('Cambios sin guardar');
    expect(button(host, 'Recargar el borrador')).toBeDefined();
  });

  it('la barra ofrece estos botones, con estos nombres y en este orden', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    const bar = host.querySelector('[role="toolbar"]') as HTMLElement;
    const labels = [...bar.querySelectorAll('button')].map((item) =>
      item.getAttribute('aria-label'),
    );
    // Los dos últimos son los de la barra angosta; el de estilo lleva su nombre a la vista.
    expect(labels.slice(-2)).toEqual([
      'Estilo del renglón: Sección',
      'Insertar',
    ]);
    // Los demás son solo íconos: sin texto visible y con su nombre para el lector (el tooltip lo pone la lib).
    for (const item of [...bar.querySelectorAll('button')].slice(0, -2)) {
      expect(item.textContent).toBe('');
      expect(item.querySelector('svg')).not.toBeNull();
      expect(item.getAttribute('aria-label')).toBeTruthy();
    }
    expect(labels.slice(0, -2)).toEqual([
      'Deshacer',
      'Rehacer',
      'Negrilla',
      'Cursiva',
      'Sección',
      'Encabezado 1',
      'Encabezado 2',
      'Encabezado 3',
      'Lista numerada',
      'Lista',
      'Bloque de cita',
      'Bloque de código',
      'Nota',
      'Enlace',
      'Mencionar',
      'Imagen',
      'Tabla',
      'Cita',
    ]);
  });

  /** Las opciones de la hoja abierta: nombre y si es la elegida. */
  const sheetOptions = () =>
    [
      ...document.body.querySelectorAll(
        'dialog[open] [data-part="select-item"]',
      ),
    ].map((item) => ({
      name: item.querySelector('span span')?.textContent,
      pressed: item.getAttribute('aria-pressed'),
    }));
  const pick = (name: string) => {
    const found = [
      ...document.body.querySelectorAll<HTMLButtonElement>(
        'dialog[open] [data-part="select-item"]',
      ),
    ].find((item) => item.querySelector('span span')?.textContent === name);
    if (!found) throw new Error(`falta la opción «${name}»`);
    found.click();
  };

  it('barra angosta: «Estilo» muestra el estilo del cursor y la hoja lo cambia', async () => {
    fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Mundo');
    await wait(20);
    button(host, 'Estilo del renglón: Texto normal').click();
    await wait(300);
    expect(sheetOptions().filter((item) => item.pressed === 'true')).toEqual([
      { name: 'Texto normal', pressed: 'true' },
    ]);
    pick('Subtítulo');
    await wait(300);
    expect(editor.getHTML()).toContain('<h4>Mundo</h4>');
    expect(button(host, 'Estilo del renglón: Subtítulo').textContent).toBe(
      'Subtítulo',
    );
  });

  it('barra angosta: «Insertar» abre la hoja de lo elegido, y nada queda marcado como elegido', async () => {
    fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Mundo');
    await wait(20);
    button(host, 'Insertar').click();
    await wait(300);
    expect(sheetOptions()).toEqual(
      [
        'Enlace',
        'Mención',
        'Cita',
        'Imagen',
        'Tabla',
        'Nota «Para qué sirve»',
      ].map((name) => ({
        name,
        pressed: 'false',
      })),
    );
    pick('Enlace');
    await wait(500);
    expect(sheetInputs('Dirección')).toHaveLength(1);
  });

  it('barra angosta: las opciones dependen del cursor (editar el enlace, ir a la nota)', async () => {
    fakeApi({ published: WITH_NOTE_AND_GLOSSARY });
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Hola');
    editor
      .chain()
      .insertContent({
        type: 'text',
        text: ' aquí',
        marks: [{ type: 'link', attrs: { href: 'https://example.org' } }],
      })
      .setTextSelection(editor.state.selection.from + 2)
      .run();
    await wait(20);
    button(host, 'Insertar').click();
    await wait(300);
    expect(sheetOptions().map((item) => item.name)).toEqual([
      'Editar enlace',
      'Mención',
      'Cita',
      'Imagen',
      'Tabla',
      'Ir a la nota',
    ]);
    pick('Ir a la nota');
    await wait(300);
    expect(editor.state.selection.$from.parent.textContent).toContain(
      'Para qué sirve.',
    );
    expect(host.querySelectorAll('[data-note]')).toHaveLength(1);
  });

  it('la barra va arriba: antes del editor en la página y pegada arriba', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    const bar = host.querySelector('[role="toolbar"]') as HTMLElement;
    const prose = host.querySelector('.ProseMirror') as HTMLElement;
    expect(
      prose.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    const css = readFileSync(
      join(import.meta.dirname, 'EditorPage.module.css'),
      'utf8',
    );
    const rule = /\.toolbar\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/position:\s*sticky/);
    // Pegada bajo la barra de bloques: sale de su altura (`--island-bar-height`, de `index.css`).
    expect(rule).toMatch(/top:\s*calc\(var\(--island-bar-height\)/);
    expect(
      readFileSync(join(import.meta.dirname, '../../index.css'), 'utf8'),
    ).toMatch(/--island-bar-height:\s*calc\(/);
    expect(rule).not.toMatch(/bottom:/);
  });

  it('tocar una cita abre la hoja con sus fuentes marcadas y la cambia', async () => {
    const published: DocumentContent = {
      ...PUBLISHED,
      sources: [
        { label: 'A', url: '' },
        { label: 'B', url: '' },
        { label: 'C', url: '' },
      ],
      sections: [
        {
          ...(PUBLISHED.sections[0] as DocumentContent['sections'][number]),
          html: '<p>Dato <em>[1, 2]</em>.</p>',
        },
      ],
    };
    const calls = fakeApi({ published });
    const host = mount();
    const editor = await editorOf(host);
    // jsdom no tiene diseño, así que el clic no se traduce a una posición: se llama al manejador del plugin.
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name !== 'citation') return;
      editor.view.someProp('handleClickOn', (handle) =>
        handle(editor.view, pos, node, pos, new MouseEvent('click'), true),
      );
    });
    await wait(300);
    const checks = [
      ...document.body.querySelectorAll('input[type="checkbox"]'),
    ] as HTMLInputElement[];
    expect(checks.map((c) => c.checked)).toEqual([true, true, false]);
    checks[2]?.click();
    await wait(20);
    button(document.body, 'Aplicar').click();
    await wait(300);
    expect(editor.getHTML()).toContain('[1, 2, 3]');
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.sections[0]?.html).toContain('[1, 2, 3]');
  });

  it('«Cita» elige fuentes de la bibliografía e inserta «[1, 2]» donde está el cursor', async () => {
    const published: DocumentContent = {
      ...PUBLISHED,
      sources: [
        { label: 'Ostrom, 1990', url: '' },
        { label: 'Ley 1757', url: '' },
        { label: 'Otra', url: '' },
      ],
    };
    const calls = fakeApi({ published });
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Hola');
    button(host, 'Cita').click();
    await wait(300);
    expect(button(document.body, 'Insertar').disabled).toBe(true);
    const boxes = [
      ...document.body.querySelectorAll('input[type="checkbox"]'),
    ] as HTMLInputElement[];
    expect(boxes).toHaveLength(3);
    // el orden en que se eligen no importa: la cita sale ordenada
    boxes[1]?.click();
    boxes[0]?.click();
    await wait(20);
    button(document.body, 'Insertar').click();
    await wait(300);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.sections[0]?.html).toBe(
      '<p>Hola<em>[1, 2]</em></p><p>Mundo</p>',
    );
    // y es una cita (nodo propio), no cursiva
    const types: string[] = [];
    editor.state.doc.descendants((node) => {
      types.push(node.type.name);
    });
    expect(types).toContain('citation');
  });

  it('«Enlace» pone un enlace con su texto donde está el cursor y guarda solo el href', async () => {
    const calls = fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Hola');
    button(host, 'Enlace').click();
    await wait(300);
    button(document.body, 'Aplicar').click();
    await wait(50);
    expect(document.body.textContent).toContain(
      'Escribe cómo se lee el enlace.',
    );
    expect(document.body.textContent).toContain('Escribe la dirección.');
    const [text, address] = [
      ...document.body.querySelectorAll('dialog[open] input'),
    ] as HTMLInputElement[];
    if (!text || !address) throw new Error('faltan los campos del enlace');
    text.value = ' la página';
    text.dispatchEvent(new Event('input', { bubbles: true }));
    address.value = 'a.co/x';
    address.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    button(document.body, 'Aplicar').click();
    await wait(300);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.sections[0]?.html).toBe(
      '<p>Hola<a href="https://a.co/x">la página</a></p><p>Mundo</p>',
    );
  });

  it('«Mencionar» escribe a la persona en el texto y guarda cómo se escribe → su nombre', async () => {
    const calls = fakeApi({
      reviewers: {
        r1: { name: 'Ana López', municipality: 'La Ceja' },
        r2: { name: 'Luis Gómez', municipality: null },
      },
    });
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Hola');
    button(host, 'Mencionar').click();
    await wait(300);
    // Sin elegir a nadie, «Insertar» no se deshabilita: al pulsarlo dice qué falta.
    expect(button(document.body, 'Insertar').disabled).toBe(false);
    button(document.body, 'Insertar').click();
    await wait(50);
    expect(document.body.textContent).toContain('Elige a la persona.');
    await pickOption('Persona', 'Ana López');
    button(document.body, 'Insertar').click();
    await wait(300);
    button(host, 'Guardar borrador').click();
    await wait();
    const saved = calls.puts[0]?.content;
    expect(saved?.peopleTerms).toEqual({ 'ana lópez': 'Ana López' });
    expect(saved?.sections[0]?.html).toContain('Ana López');
  });

  /** Selecciona esos textos, abre «Mencionar» y elige a Ana López. */
  async function mentionSelection(from: string, to = from, extra = 0) {
    const calls = fakeApi({
      published: {
        ...PUBLISHED,
        sections: PUBLISHED.sections.map((section) => ({
          ...section,
          // Formato solo en parte de la frase: reescribirla lo perdería.
          html: '<p>Habló la <strong>alcaldesa</strong> hoy</p><p>Mundo</p>',
        })),
      },
      reviewers: { r1: { name: 'Ana López', municipality: 'La Ceja' } },
    });
    const host = mount();
    const editor = await editorOf(host);
    const find = (text: string) => {
      let at = -1;
      editor.state.doc.descendants((node, pos) => {
        const index = node.isText ? (node.text?.indexOf(text) ?? -1) : -1;
        if (index >= 0 && at < 0) at = pos + index;
      });
      if (at < 0) throw new Error(`falta «${text}»`);
      return at;
    };
    editor.commands.setTextSelection({
      from: find(from),
      to: find(to) + to.length + extra,
    });
    await wait(20);
    button(host, 'Mencionar').click();
    await wait(300);
    await pickOption('Persona', 'Ana López');
    const written = () => inputs(document.body, 'Se escribe')[0];
    const finish = async () => {
      button(document.body, 'Insertar').click();
      await wait(300);
      button(host, 'Guardar borrador').click();
      await wait();
      return calls.puts[0]?.content;
    };
    return { written, finish };
  }

  it('«Mencionar» con texto seleccionado: ese es el texto, y no se reescribe', async () => {
    // Con el espacio que suele colarse al seleccionar.
    const { written, finish } = await mentionSelection('la ', 'alcaldesa', 1);
    expect(written()?.value).toBe('la alcaldesa');
    const saved = await finish();
    expect(saved?.peopleTerms).toEqual({ 'la alcaldesa': 'Ana López' });
    expect(saved?.sections[0]?.html).toBe(
      '<p>Habló la <strong>alcaldesa</strong> hoy</p><p>Mundo</p>',
    );
  });

  it('«Mencionar» con texto seleccionado: si se cambia en la hoja, lo reemplaza', async () => {
    const { written, finish } = await mentionSelection('la ', 'alcaldesa');
    write(written() as HTMLInputElement, 'Ana');
    const saved = await finish();
    expect(saved?.peopleTerms).toEqual({ ana: 'Ana López' });
    expect(saved?.sections[0]?.html).toContain('<p>Habló Ana hoy</p>');
  });

  it('«Mencionar» con una selección de varios renglones no borra nada', async () => {
    const { written, finish } = await mentionSelection('alcaldesa', 'Mun');
    expect(written()?.value).toBe('Ana López');
    const saved = await finish();
    expect(saved?.sections[0]?.html).toContain('la <strong>alcaldesa');
    expect(saved?.sections[0]?.html).toContain('<p>MunAna López do</p>');
  });

  it('tocar un nombre mencionado deja cambiar a quién apunta', async () => {
    const published: DocumentContent = {
      ...PUBLISHED,
      sections: PUBLISHED.sections.map((section, index) =>
        index === 0
          ? { ...section, html: '<p>Hola Ana López</p><p>Mundo</p>' }
          : section,
      ),
      peopleTerms: { 'ana lópez': 'Ana López' },
    };
    const calls = fakeApi({
      published,
      reviewers: {
        r1: { name: 'Ana López', municipality: 'La Ceja' },
        r2: { name: 'Ana María Ruiz', municipality: 'Guarne' },
      },
    });
    const host = mount();
    await editorOf(host);
    await wait(100);
    const mark = host.querySelector('[data-person]') as HTMLElement | null;
    expect(mark?.dataset.person).toBe('Ana López');
    mark?.click();
    await wait(300);
    expect(document.body.textContent).toContain('Editar la mención');
    await pickOption('Persona', 'Ana María Ruiz');
    button(document.body, 'Aplicar').click();
    await wait(300);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.peopleTerms).toEqual({
      'ana lópez': 'Ana María Ruiz',
    });
  });

  it('«Quitar mención» deja el texto y borra a la persona del documento', async () => {
    const published: DocumentContent = {
      ...PUBLISHED,
      sections: PUBLISHED.sections.map((section, index) =>
        index === 0
          ? { ...section, html: '<p>Hola Ana López</p><p>Mundo</p>' }
          : section,
      ),
      peopleTerms: { 'ana lópez': 'Ana López' },
    };
    const calls = fakeApi({ published });
    const host = mount();
    await editorOf(host);
    await wait(100);
    (host.querySelector('[data-person]') as HTMLElement).click();
    await wait(300);
    button(document.body, 'Quitar mención').click();
    await wait(300);
    expect(host.querySelector('[data-person]')).toBeNull();
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.peopleTerms).toEqual({});
    expect(calls.puts[0]?.content.sections[0]?.html).toContain('Ana López');
  });

  it('el editor no tiene sección de tareas: se manejan desde el documento', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    await wait(100);
    expect(host.querySelector('#tareas')).toBeNull();
  });

  it('sin fuentes, «Cita» manda a la bibliografía y no deja insertar', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    button(host, 'Cita').click();
    await wait(300);
    expect(document.body.textContent).toContain('Todavía no hay fuentes');
    expect(button(document.body, 'Insertar').disabled).toBe(true);
  });

  it('un formato activo queda marcado en la barra', async () => {
    fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Hola');
    button(host, 'Encabezado 1').click();
    await wait(20);
    expect(button(host, 'Encabezado 1').getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(button(host, 'Encabezado 2').getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('el botón «Sección» convierte el renglón en un título y parte la sección', async () => {
    const calls = fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Mundo');
    button(host, 'Sección').click();
    await wait(20);
    expect(titles(host)).toEqual(['Primera', 'Mundo']);
    button(host, 'Guardar borrador').click();
    await wait();
    const saved = calls.puts[0]?.content.sections ?? [];
    expect(saved.map((item) => item.html)).toEqual(['<p>Hola</p>', '']);
    expect(saved[0]?.id).toBe('uno');
  });

  it('el formato de la barra se aplica al texto', async () => {
    fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    editor.commands.setTextSelection({ from: 10, to: 12 });
    button(host, 'Negrilla').click();
    await wait(20);
    expect(editor.getHTML()).toContain('<strong>');
  });

  it('una sección nueva se hace con el botón «Sección»: recibe id propio y se le puede escribir', async () => {
    const calls = fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Mundo');
    button(host, 'Sección').click();
    await wait(20);
    // Enter en el título pasa al cuerpo de la sección nueva
    editor.view.dom.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    editor.commands.insertContent('Texto nuevo');
    await wait(20);
    button(host, 'Guardar borrador').click();
    await wait();
    const saved = calls.puts[0]?.content.sections ?? [];
    expect(saved.map((item) => item.title)).toEqual(['Primera', 'Mundo']);
    expect(saved.map((item) => item.num)).toEqual(['1', '2']);
    expect(saved[1]?.id).toMatch(/^s-[0-9a-f]{8}$/);
    expect(saved[1]?.html).toBe('<p>Texto nuevo</p>');
  });

  it('no hay botones de agregar sección ni de agregar glosario, ni vista previa', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    for (const text of [
      'Agregar sección',
      'Agregar glosario',
      'Vista previa',
    ]) {
      expect(() => button(host, text)).toThrow();
    }
  });

  it('el glosario vacío no se guarda; con términos, sí, como anexo', async () => {
    const calls = fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Hola', '!');
    await wait(20);
    button(host, 'Guardar borrador').click();
    await wait();
    expect(calls.puts[0]?.content.sections.map((item) => item.id)).toEqual([
      'uno',
    ]);

    button(host, 'Agregar término').click();
    await wait(300);
    write(sheetInputs('Término')[0] as HTMLInputElement, 'T');
    write(sheetInputs('Definición')[0] as HTMLInputElement, 'D');
    button(document.body, 'Aplicar').click();
    await wait(300);
    button(host, 'Guardar borrador').click();
    await wait();
    const added = calls.puts[1]?.content.sections[1];
    expect(added?.id).toBe('glosario');
    expect(added?.num).toBe('A');
    expect(added?.html).toBe('<dl><dt>T</dt><dd>D</dd></dl>');
  });

  it('los botones de guardar, publicar y descartar van en la barra de la página, no junto al título, y llevan ícono', async () => {
    fakeApi();
    const host = mount();
    await editorOf(host);
    const header = host.querySelector('header') as HTMLElement;
    const title = host.querySelector('h1') as HTMLElement;
    for (const text of ['Guardar borrador', 'Publicar…', 'Descartar']) {
      const item = button(host, text);
      // o el propio botón está en la barra, o lo está el del menú que lo trae
      const menu = item.closest('[data-part="menu"]');
      const inBar = menu
        ? menuTriggers(header).length > 0
        : header.contains(item);
      expect(inBar).toBe(true);
      expect(title.parentElement?.contains(item)).toBe(false);
      expect(item.querySelector('svg')).not.toBeNull();
    }
  });

  it('«Nota» queda marcado cuando el cursor está en una nota, y «Cita» cuando está en una cita', async () => {
    fakeApi({
      published: {
        ...WITH_NOTE_AND_GLOSSARY,
        sources: [{ label: 'A', url: '' }],
        sections: [
          {
            ...(WITH_NOTE_AND_GLOSSARY
              .sections[0] as DocumentContent['sections'][number]),
            html: '<p><strong>Para qué sirve.</strong> Explica.</p><p>Dato <em>[1]</em></p>',
          },
          WITH_NOTE_AND_GLOSSARY
            .sections[1] as DocumentContent['sections'][number],
        ],
      },
    });
    const host = mount();
    const editor = await editorOf(host);
    cursorAtEndOf(editor, 'Hola'.replace('Hola', 'Para qué sirve. Explica.'));
    await wait(20);
    expect(button(host, 'Nota').getAttribute('aria-pressed')).toBe('true');
    expect(button(host, 'Cita').getAttribute('aria-pressed')).toBe('false');

    let citation = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'citation') citation = pos;
    });
    editor.commands.setNodeSelection(citation);
    await wait(20);
    expect(button(host, 'Cita').getAttribute('aria-pressed')).toBe('true');
    expect(button(host, 'Nota').getAttribute('aria-pressed')).toBe('false');
  });

  it('publicar avisa qué comentarios se pierden, guarda y publica', async () => {
    const original = PUBLISHED.sections[0]?.html ?? '';
    const calls = fakeApi({
      comments: [
        {
          id: 'c1',
          blockId: blockId(original, 0),
          parentId: null,
          authorId: 'r2',
          authorName: 'Luis',
          authorMunicipality: null,
          text: 'ojo',
          blockExcerpt: 'Hola',
          createdAt: '2026-01-01',
          resolved: false,
        },
      ],
    });
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Hola', ' con muchas palabras nuevas');
    await wait(20);
    button(host, 'Publicar…').click();
    await wait(300);
    const sheet = document.body.textContent ?? '';
    expect(sheet).toContain('1 comentario y 0 OK dejarán de aplicar');
    expect(sheet).toContain('«Hola»');

    button(document.body, 'Publicar').click();
    await wait(400);
    expect(calls.puts).toHaveLength(1);
    expect(calls.puts[0]?.content.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(calls.publishes).toEqual([{ expectedRevision: 1 }]);
    expect(window.location.pathname).toBe('/d/doc');
  });

  it('al publicar, propone la versión siguiente y no deja una igual o anterior', async () => {
    const calls = fakeApi();
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Hola', ' nuevo');
    await wait(20);
    button(host, 'Publicar…').click();
    await wait(300);
    expect((sheetInputs('Actual')[0] as HTMLInputElement).value).toBe('1.0');
    expect((sheetInputs('Actual')[0] as HTMLInputElement).disabled).toBe(true);
    const field = sheetInputs('Nueva')[0] as HTMLInputElement;
    expect(field.value).toBe('1.1');
    write(field, '1.0');
    await wait(20);
    expect(document.body.textContent).toContain('posterior a la actual');
    // No se deshabilita: al pulsarlo no publica y la hoja sigue abierta.
    button(document.body, 'Publicar').click();
    await wait(50);
    expect(calls.puts).toHaveLength(0);
    expect(document.body.textContent).toContain('Publicar cambios');
    write(field, '2.0');
    await wait(20);
    button(document.body, 'Publicar').click();
    await wait(400);
    expect(calls.puts[0]?.content.version).toBe('2.0');
  });

  it('si lo publicado cambió, pregunta y publica con force solo si se confirma', async () => {
    const calls = fakeApi({ publishResults: ['draft_stale', 'ok'] });
    const host = mount();
    const editor = await editorOf(host);
    typeAtEndOf(editor, 'Hola', ' cambio');
    await wait(20);
    button(host, 'Publicar…').click();
    await wait(300);
    button(document.body, 'Publicar').click();
    await wait(400);
    expect(document.body.textContent).toContain('El documento cambió');
    button(document.body, 'Publicar de todos modos').click();
    await wait(400);
    expect(calls.publishes).toEqual([
      { expectedRevision: 1 },
      { expectedRevision: 1, force: true },
    ]);
    expect(window.location.pathname).toBe('/d/doc');
  });

  it('descartar pide confirmación y borra el borrador', async () => {
    const calls = fakeApi({
      draft: { revision: 2, content: PUBLISHED },
    });
    const host = mount();
    await editorOf(host);
    button(host, 'Descartar').click();
    await wait(300);
    expect(calls.discards).toBe(0);
    button(document.body, 'Descartar').click();
    await wait(400);
    expect(calls.discards).toBe(1);
    expect(window.location.pathname).toBe('/d/doc');
  });

  it('quien puede editar el documento sin ser admin sí ve el editor', async () => {
    localStorage.setItem(
      'review:session',
      JSON.stringify({ token: 't', reviewer: member }),
    );
    fakeApi({ me: member as typeof admin, canEdit: true });
    const host = mount();
    await editorOf(host);
    expect(host.textContent).not.toContain('No puedes editar este documento');
    expect(host.querySelector('.ProseMirror')).not.toBeNull();
  });

  it('en la configuración, quien creó elige quién puede editar', async () => {
    const calls = fakeApi({ canEdit: true, canManage: true });
    const host = mount();
    await editorOf(host);
    await wait(200);
    const text = host.textContent ?? '';
    expect(text).toContain('Configuración');
    // Quién creó y editó va en la página del documento, no aquí.
    expect(text).not.toContain('Creado');
    expect(text).toContain('Solo admins y quien lo creó');
    pickRow(host, 'Quién puede editar').click();
    await wait(400);
    button(document.body, 'Guardar').click();
    await wait(300);
    expect(calls.editors).toEqual([{ personIds: [], labelIds: [] }]);
  });

  it('sin permiso para gestionarlo, la lista se ve pero no se abre', async () => {
    fakeApi({ canEdit: true, canManage: false });
    const host = mount();
    await editorOf(host);
    await wait(200);
    expect(host.textContent).toContain('Solo admins y quien lo creó');
    expect(
      [...host.querySelectorAll('button')].some((item) =>
        item.textContent?.includes('Solo admins y quien lo creó'),
      ),
    ).toBe(false);
  });

  it('quien no puede editar el documento no ve el editor', async () => {
    localStorage.setItem(
      'review:session',
      JSON.stringify({ token: 't', reviewer: member }),
    );
    fakeApi({ me: member as typeof admin });
    const host = mount();
    await wait();
    expect(host.textContent).toContain('No puedes editar este documento');
    expect(host.querySelector('.ProseMirror')).toBeNull();
  });
});
