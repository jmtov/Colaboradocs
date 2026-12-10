// @vitest-environment happy-dom
import { parseDescription, type RichDoc } from '@colaboradocs/review-core';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import RichTextEditor from './RichTextEditor';
import RichTextView from './RichTextView';

let host: HTMLElement;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function doc(input: unknown): RichDoc {
  const parsed = parseDescription(input);
  if (!parsed.ok || !parsed.value)
    throw new Error('descripción de prueba inválida');
  return parsed.value;
}

afterEach(() => host.remove());

function mount(view: () => import('solid-js').JSX.Element) {
  host = document.createElement('div');
  document.body.appendChild(host);
  render(view, host);
}

describe('RichTextView', () => {
  it('dibuja negrita, cursiva, enlaces con rel seguro, saltos y listas anidadas', () => {
    mount(() => (
      <RichTextView
        doc={doc({
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: 'Hola ',
                  marks: [{ type: 'bold' }, { type: 'italic' }],
                },
                {
                  type: 'text',
                  text: 'sitio',
                  marks: [{ type: 'link', attrs: { href: 'https://a.test' } }],
                },
              ],
            },
            {
              type: 'orderedList',
              content: [
                {
                  type: 'listItem',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'uno' }],
                    },
                    {
                      type: 'bulletList',
                      content: [
                        {
                          type: 'listItem',
                          content: [
                            {
                              type: 'paragraph',
                              content: [{ type: 'text', text: 'sub' }],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        })}
      />
    ));
    expect(host.querySelector('strong em')?.textContent).toBe('Hola ');
    const link = host.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://a.test');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(host.querySelector('ol > li > ul > li')?.textContent).toBe('sub');
  });

  it('el texto con HTML se muestra tal cual, sin interpretarlo', () => {
    mount(() => <RichTextView doc={doc('<img src=x onerror=alert(1)>')} />);
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('RichTextEditor', () => {
  it('es un cuadro de texto editable y accesible', async () => {
    mount(() => (
      <RichTextEditor label="Descripción" value={null} onChange={() => {}} />
    ));
    await wait(20);
    const surface = host.querySelector('[role="textbox"]') as HTMLElement;
    expect(surface).not.toBeNull();
    expect(surface.getAttribute('contenteditable')).toBe('true');
  });

  it('arranca con el valor que recibe', async () => {
    mount(() => (
      <RichTextEditor
        label="Descripción"
        value={doc('Hola mundo')}
        onChange={() => {}}
      />
    ));
    await wait(20);
    expect(host.querySelector('[role="textbox"]')?.textContent).toBe(
      'Hola mundo',
    );
  });
});

describe('encabezados', () => {
  it('la vista dibuja h3 y h4, y la barra del editor los ofrece', async () => {
    mount(() => (
      <RichTextView
        doc={doc('### Criterio de aceptación\n\nUn texto\n\n#### Detalle')}
      />
    ));
    expect(host.querySelector('h3')?.textContent).toBe(
      'Criterio de aceptación',
    );
    expect(host.querySelector('h4')?.textContent).toBe('Detalle');
    host.remove();
    mount(() => (
      <RichTextEditor
        label="Descripción"
        value={doc('### Criterio')}
        onChange={() => {}}
      />
    ));
    await wait(20);
    expect(host.querySelector('.ProseMirror h3')?.textContent).toBe('Criterio');
    const labels = [...host.querySelectorAll('[role="toolbar"] button')].map(
      (b) => b.getAttribute('aria-label'),
    );
    expect(labels).toContain('Sección');
    expect(labels).toContain('Subsección');
  });
});
