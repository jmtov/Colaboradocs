// @vitest-environment happy-dom
import { OverlayProvider as UiOverlayProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BlockLayer from '../BlockLayer/BlockLayer';
import { BottomSheet } from '../index';
import ReviewProvider from '../ReviewProvider/ReviewProvider';

const me = { id: 'r1', name: 'Ana López', isAdmin: false, municipality: null };
const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

beforeEach(() => {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body = url.endsWith('/review')
        ? {
            me,
            comments: [
              {
                id: 'c1',
                blockId: 'b1',
                parentId: null,
                authorId: 'r1',
                authorName: 'Ana López',
                authorMunicipality: null,
                text: 'Revisa esto @José Barrera, por favor',
                blockExcerpt: '',
                createdAt: '2026-11-10T10:00:00.000Z',
                resolved: false,
              },
            ],
            approvals: [],
            reviewers: {
              r2: { name: 'José Barrera', municipality: 'San Rafael' },
            },
          }
        : [];
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <UiOverlayProvider>
          <ReviewProvider
            documentId="d"
            personSheet={(props) => (
              <BottomSheet
                open={props.open}
                kicker="Hoja de la app"
                title={props.person.name}
                onClose={props.onClose}
              >
                <p>{`id:${props.person.id}`}</p>
              </BottomSheet>
            )}
          >
            <BlockLayer>
              <p data-block-id="b1">Primer párrafo</p>
            </BlockLayer>
          </ReviewProvider>
        </UiOverlayProvider>
      ),
      host,
    ),
  );
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

const press = (element: Element | null | undefined) =>
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('mención con la hoja de persona de la app', () => {
  it('tocar una @ abre la hoja de la app, con el id de la persona', async () => {
    await wait();
    press(document.querySelector('[data-block-id="b1"] button'));
    await wait();
    const mention = [...document.querySelectorAll('dialog[open] button')].find(
      (button) => button.textContent === '@José Barrera',
    );
    press(mention);
    await wait(300);
    const sheets = [...document.querySelectorAll('dialog[open]')];
    const last = sheets.at(-1);
    expect(last?.textContent).toContain('Hoja de la app');
    expect(last?.textContent).toContain('id:r2');
  });
});
