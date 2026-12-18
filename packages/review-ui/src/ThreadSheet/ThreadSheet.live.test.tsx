// @vitest-environment happy-dom

import type { ReviewComment } from '@colaboradocs/review-core';
import { OverlayProvider as UiOverlayProvider } from '@enrique/ui';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BlockLayer from '../BlockLayer/BlockLayer';
import ReviewProvider from '../ReviewProvider/ReviewProvider';

const me = { id: 'r1', name: 'Ana', isAdmin: false, municipality: null };
const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

const comment = (
  id: string,
  extra: Partial<ReviewComment> = {},
): ReviewComment => ({
  id,
  blockId: 'b1',
  parentId: null,
  authorId: 'r1',
  authorName: 'Ana',
  authorMunicipality: null,
  text: `Texto de ${id}`,
  blockExcerpt: '',
  createdAt: '2026-11-10T10:00:00.000Z',
  resolved: false,
  ...extra,
});

/** Lo que hay en el servidor: cada lectura devuelve objetos nuevos. */
let comments: ReviewComment[] = [];
let posted: { blockId: string }[] = [];
const [html, setHtml] = createSignal('');
const [documentId, setDocumentId] = createSignal('d');

beforeEach(() => {
  comments = [comment('c1'), comment('r1c', { parentId: 'c1' }), comment('c2')];
  posted = [];
  setHtml('<p data-block-id="b1">Primer párrafo</p>');
  setDocumentId('d');
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && url.endsWith('/comments')) {
        posted.push(JSON.parse(String(init.body)));
        return new Response('{}', { status: 201 });
      }
      const body = url.endsWith('/review')
        ? { me, comments, approvals: [], reviewers: {} }
        : [];
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function open() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <UiOverlayProvider>
          <ReviewProvider documentId={documentId()}>
            <BlockLayer>
              <div innerHTML={html()} />
            </BlockLayer>
          </ReviewProvider>
        </UiOverlayProvider>
      ),
      host,
    ),
  );
  await wait();
  document
    .querySelector<HTMLButtonElement>('[data-block-id="b1"] button')
    ?.click();
  await wait();
}

/** Como el sondeo al volver a la pestaña. */
async function refresh() {
  document.dispatchEvent(new Event('visibilitychange'));
  await wait();
}

const sheet = () => document.querySelector<HTMLElement>('dialog[open]');
const text = () => sheet()?.textContent ?? '';
const quote = () => sheet()?.querySelector('blockquote')?.textContent;
const button = (label: string) =>
  [...(sheet()?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent?.trim() === label,
  );
const boxes = () => [...(sheet()?.querySelectorAll('textarea') ?? [])];
function write(box: HTMLTextAreaElement, value: string) {
  box.value = value;
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('hoja de comentarios: título, resueltos y vacío', () => {
  it('cuenta lo que está a la vista y guarda los resueltos plegados', async () => {
    comments.push(
      comment('borrado', { text: null }),
      comment('hecho', { resolved: true }),
    );
    await open();
    // c1, su respuesta y c2: ni el eliminado ni el resuelto.
    expect(text()).toContain('Comentarios (3)');
    expect(text()).not.toContain('Texto de hecho');
    button('Comentarios resueltos (1)')?.click();
    expect(text()).toContain('Texto de hecho');
  });

  it('sin comentarios lo dice', async () => {
    comments = [comment('otro', { blockId: 'b1' })];
    await open();
    comments = [];
    await refresh();
    expect(text()).toContain('Todavía no hay comentarios aquí');
    expect(text()).toContain('Primer comentario');
  });
});

describe('hoja de comentarios: llega una lectura nueva', () => {
  it('lo plegado y lo que se está escribiendo se conservan', async () => {
    comments.push(comment('hecho', { resolved: true }));
    await open();
    button('1 respuesta')?.click();
    button('Comentarios resueltos (1)')?.click();
    // La respuesta a c2, a medio escribir, y el comentario nuevo.
    sheet()
      ?.querySelectorAll<HTMLButtonElement>('button[aria-label="Responder"]')[1]
      ?.click();
    const [reply, fresh] = boxes();
    if (!reply || !fresh) throw new Error('faltan las cajas');
    write(reply, 'respuesta a medias');
    write(fresh, 'comentario a medias');

    comments = comments.map((c) =>
      c.id === 'c2' ? { ...c, text: 'Cambiado por otro' } : { ...c },
    );
    await refresh();

    expect(text()).toContain('Cambiado por otro');
    expect(text()).not.toContain('Texto de r1c');
    expect(text()).toContain('Texto de hecho');
    expect(boxes()).toEqual([reply, fresh]);
    expect(boxes().map((box) => box.value)).toEqual([
      'respuesta a medias',
      'comentario a medias',
    ]);
  });
});

describe('hoja de comentarios: el bloque cambió de texto', () => {
  const move = () => {
    comments = comments.map((c) => ({
      ...c,
      blockId: 'b2',
      blockExcerpt: 'Extracto guardado',
    }));
  };

  it('la hoja abierta sigue a sus comentarios, con la cita nueva', async () => {
    await open();
    move();
    await refresh();
    expect(text()).toContain('Texto de c1');
    // El contenido todavía no llegó: vale el extracto.
    expect(quote()).toBe('Extracto guardado');

    setHtml('<p data-block-id="b2">Párrafo reescrito</p>');
    await wait();
    expect(quote()).toBe('Párrafo reescrito');

    const box = boxes().at(-1);
    if (!box) throw new Error('falta la caja');
    write(box, 'sigo aquí');
    button('Comentar')?.click();
    await wait();
    expect(posted.map((c) => c.blockId)).toEqual(['b2']);
  });

  it('al cambiar de documento se olvida la mudanza', async () => {
    await open();
    move();
    await refresh();
    // Otro documento con un bloque del mismo id: sus comentarios son los suyos.
    comments = [comment('ajeno')];
    setDocumentId('otro');
    await wait();
    expect(text()).toContain('Texto de ajeno');
  });
});
