import { describe, expect, it } from 'vitest';
import type { RichDoc } from './description.types';
import {
  descriptionToText,
  isEmptyDescription,
  parseDescription,
  textToDescription,
} from './description.utils';
import {
  MAX_DESCRIPTION_CHARS,
  MAX_DESCRIPTION_LIST_DEPTH,
  MAX_DESCRIPTION_NODES,
} from './task.constants';

const text = (value: string, marks?: object[]) => ({
  type: 'text',
  text: value,
  ...(marks ? { marks } : {}),
});
const para = (...content: object[]) => ({
  type: 'paragraph',
  ...(content.length > 0 ? { content } : {}),
});
const doc = (...content: object[]) => ({ type: 'doc', content });
const item = (...content: object[]) => ({ type: 'listItem', content });
const ok = (input: unknown) => {
  const result = parseDescription(input);
  if (!result.ok) throw new Error(result.error);
  return result.value;
};
const bad = (input: unknown) => {
  const result = parseDescription(input);
  expect(result.ok).toBe(false);
};

describe('parseDescription: JSON de TipTap', () => {
  it('acepta párrafos con negrita, cursiva, enlaces, saltos y listas anidadas', () => {
    const input = doc(
      para(
        text('Hola ', [{ type: 'italic' }, { type: 'bold' }]),
        { type: 'hardBreak' },
        text('sitio', [{ type: 'link', attrs: { href: 'https://a.test/x' } }]),
      ),
      {
        type: 'bulletList',
        content: [
          item(para(text('uno')), {
            type: 'orderedList',
            content: [item(para(text('uno.uno')))],
          }),
        ],
      },
    );
    const value = ok(input) as RichDoc;
    expect(value.content).toHaveLength(2);
    // Las marcas quedan en orden fijo, sin importar cómo vinieran.
    const first = value.content[0];
    expect(first?.type === 'paragraph' && first.content?.[0]).toMatchObject({
      marks: [{ type: 'bold' }, { type: 'italic' }],
    });
  });

  it('del enlace solo se guarda el href (TipTap manda también target, rel y class)', () => {
    const value = ok(
      doc(
        para(
          text('x', [
            {
              type: 'link',
              attrs: {
                href: 'mailto:a@b.test',
                target: '_blank',
                rel: 'noopener',
                class: 'c',
              },
            },
          ]),
        ),
      ),
    ) as RichDoc;
    expect(JSON.stringify(value)).toBe(
      JSON.stringify(
        doc(
          para(
            text('x', [{ type: 'link', attrs: { href: 'mailto:a@b.test' } }]),
          ),
        ),
      ),
    );
  });

  it('rechaza enlaces que no son http, https o mailto', () => {
    for (const href of [
      'javascript:alert(1)',
      'data:text/html,<b>',
      'ftp://x.test',
      '/relativo',
      'no es un enlace',
    ]) {
      bad(doc(para(text('x', [{ type: 'link', attrs: { href } }]))));
    }
    bad(doc(para(text('x', [{ type: 'link' }]))));
  });

  it('rechaza nodos y marcas fuera de la lista: encabezado, imagen, código, subrayado, script', () => {
    bad(doc({ type: 'heading', attrs: { level: 1 }, content: [text('x')] }));
    bad(doc({ type: 'image', attrs: { src: 'https://a.test/i.png' } }));
    bad(doc({ type: 'codeBlock', content: [text('x')] }));
    bad(doc(para(text('x', [{ type: 'underline' }]))));
    bad(doc(para({ type: 'script', text: 'x' })));
    bad(doc(para({ type: 'text' })));
  });

  it('rechaza lo que no es un documento', () => {
    for (const input of [
      42,
      true,
      [],
      {},
      { type: 'paragraph' },
      { type: 'doc' },
    ]) {
      bad(input);
    }
  });

  it('una lista vacía o un elemento vacío no valen; dentro de un elemento solo párrafos y listas', () => {
    bad(doc({ type: 'bulletList', content: [] }));
    bad(doc({ type: 'bulletList', content: [item()] }));
    bad(doc({ type: 'bulletList', content: [para(text('x'))] }));
    bad(
      doc({
        type: 'bulletList',
        content: [item({ type: 'heading', content: [] })],
      }),
    );
  });

  it('pone tope a la profundidad de las listas', () => {
    const nest = (depth: number): object =>
      depth === 0
        ? para(text('fondo'))
        : { type: 'bulletList', content: [item(nest(depth - 1))] };
    ok(doc(nest(MAX_DESCRIPTION_LIST_DEPTH)));
    bad(doc(nest(MAX_DESCRIPTION_LIST_DEPTH + 1)));
  });

  it('pone tope al texto y a la cantidad de nodos', () => {
    ok(doc(para(text('a'.repeat(MAX_DESCRIPTION_CHARS)))));
    bad(doc(para(text('a'.repeat(MAX_DESCRIPTION_CHARS + 1)))));
    bad(
      doc(...Array.from({ length: MAX_DESCRIPTION_NODES + 1 }, () => para())),
    );
  });

  it('sin texto es lo mismo que sin descripción: null; los párrafos vacíos del final se quitan', () => {
    expect(ok(null)).toBeNull();
    expect(ok(doc())).toBeNull();
    expect(ok(doc(para(), para(text('   '))))).toBeNull();
    const value = ok(doc(para(text('hola')), para(), para())) as RichDoc;
    expect(value.content).toHaveLength(1);
  });
});

describe('parseDescription: texto plano (el agente)', () => {
  it('párrafos, saltos y listas', () => {
    const value = ok('Primero\nsigue\n\n- a\n- b\n\n1. uno\n2) dos') as RichDoc;
    expect(value.content.map((block) => block.type)).toEqual([
      'paragraph',
      'bulletList',
      'orderedList',
    ]);
    expect(descriptionToText(value)).toBe(
      'Primero\nsigue\n\n- a\n- b\n\n1. uno\n2. dos',
    );
  });

  it('vacío o solo espacios es sin descripción; con tope', () => {
    expect(ok('')).toBeNull();
    expect(ok('  \n \n')).toBeNull();
    bad('a'.repeat(MAX_DESCRIPTION_CHARS + 1));
    bad('a'.repeat(MAX_DESCRIPTION_CHARS * 2 + 1));
    bad(
      Array.from({ length: MAX_DESCRIPTION_NODES + 1 }, () => '- x').join('\n'),
    );
  });

  it('el HTML se queda como texto: no se interpreta', () => {
    const value = ok('<script>alert(1)</script>') as RichDoc;
    expect(descriptionToText(value)).toBe('<script>alert(1)</script>');
    expect(JSON.stringify(value)).not.toContain('"script"');
  });
});

describe('descriptionToText', () => {
  it('lleva los enlaces como «texto (dirección)», anida con sangría y numera', () => {
    const value = ok(
      doc(
        para(
          text('mira '),
          text('esto', [{ type: 'link', attrs: { href: 'https://a.test' } }]),
          text('https://b.test', [
            { type: 'link', attrs: { href: 'https://b.test' } },
          ]),
        ),
        {
          type: 'orderedList',
          content: [
            item(para(text('uno')), {
              type: 'bulletList',
              content: [item(para(text('sub')))],
            }),
            item(para(text('dos'))),
          ],
        },
      ),
    );
    expect(descriptionToText(value)).toBe(
      'mira esto (https://a.test)https://b.test\n\n1. uno\n  - sub\n2. dos',
    );
  });

  it('sin descripción es el texto vacío', () => {
    expect(descriptionToText(null)).toBe('');
    expect(isEmptyDescription(textToDescription(''))).toBe(true);
  });
});

describe('encabezados', () => {
  const heading = (level: number, ...content: object[]) => ({
    type: 'heading',
    attrs: { level },
    ...(content.length > 0 ? { content } : {}),
  });

  it('acepta los niveles 3 y 4 con texto en línea y los lleva al texto plano como «###» y «####»', () => {
    const value = ok(
      doc(
        heading(3, text('Criterio de aceptación')),
        para(text('Debe pasar')),
        heading(4, text('Detalle', [{ type: 'bold' }])),
      ),
    );
    expect(descriptionToText(value)).toBe(
      '### Criterio de aceptación\n\nDebe pasar\n\n#### Detalle',
    );
  });

  it('rechaza otros niveles, sin nivel, o con contenido que no es en línea', () => {
    bad(doc(heading(1, text('x'))));
    bad(doc(heading(2, text('x'))));
    bad(doc(heading(5, text('x'))));
    bad(doc({ type: 'heading', content: [text('x')] }));
    bad(doc(heading(3, para(text('x')))));
    bad(doc({ type: 'listItem', content: [heading(3, text('x'))] }));
    bad(
      doc({
        type: 'bulletList',
        content: [item(heading(3, text('x')))],
      }),
    );
  });

  it('en texto plano, «#» a «###» es sección (3) y «####» o más, subsección (4); corta la lista y el párrafo', () => {
    const value = ok('Antes\n## Criterio\n- a\n#### Nota\ntexto') as RichDoc;
    expect(
      value.content.map((block) =>
        block.type === 'heading' ? block.attrs.level : block.type,
      ),
    ).toEqual(['paragraph', 3, 'bulletList', 4, 'paragraph']);
  });

  it('un documento con solo un encabezado vacío sigue siendo sin descripción', () => {
    expect(ok(doc(heading(3)))).toBeNull();
  });
});
