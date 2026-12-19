import type { Deck, Slide, Theme } from '@colaboradocs/deck-core';
import { describe, expect, it } from 'vitest';
import { icon } from './icons.utils';
import { renderDeck, renderSlides } from './index';

const IMG = '"><img src=x onerror=alert(1)>';
const STYLE_END = '</style><script>alert(1)</script>';
const DECL = ';position:fixed;inset:0';
const ATTR = 'x" onmouseover="alert(1)';

const theme: Theme = {
  id: 'demo',
  name: 'Demo',
  baseMode: 'light',
  colors: {
    light: {
      bg: '#fff',
      ink: '#000',
      accent: '#000',
      accentSurface: '#f80',
      onAccent: '#000',
    },
    dark: {
      bg: '#000',
      ink: '#fff',
      accent: '#fff',
      accentSurface: '#f80',
      onAccent: '#000',
    },
  },
  categories: [{ id: 'a', name: 'A', light: '#111', dark: '#eee' }],
  tokens: {},
  fonts: [{ family: 'Demo', weight: '200 800', file: 'demo.woff2' }],
};

const deckOf = (...slides: object[]): Deck =>
  ({
    version: 1,
    id: 'd',
    title: 't',
    lang: 'es',
    theme: 'demo',
    slides,
  }) as unknown as Deck;

const slideOf = (extra: object): Slide =>
  ({ kind: 'content', body: [], ...extra }) as unknown as Slide;

/** Render como lo hace el editor: sin validar. */
const full = (
  slide: object,
  t: Theme = theme,
  options: object = {},
  deckExtra: object = {},
) =>
  renderDeck({ ...deckOf(slide), ...deckExtra } as Deck, t, {
    skipValidation: true,
    ...options,
  }).html;
const slides = (slide: object, preview = false) =>
  renderSlides(deckOf(slide), { preview }).join('\n');

/** El payload no debe aparecer como marcado vivo. */
function expectInert(html: string) {
  expect(html).not.toContain('<img src=x');
  expect(html).not.toContain('onerror=alert(1)>');
  expect(html).not.toContain('</style><script>alert');
  expect(html).not.toContain('" onmouseover="');
  expect(html).not.toContain('position:fixed');
}

describe('A1 hand-raise', () => {
  it('escapa el texto', () => {
    const html = slides(
      slideOf({
        body: [
          { kind: 'custom', component: 'hand-raise', props: { text: IMG } },
        ],
      }),
    );
    expectInert(html);
  });
});

describe('A2-A5 clases y atributos del slide', () => {
  it('tone, density, kind y category no meten clases ni atributos', () => {
    const html = slides(
      slideOf({ tone: ATTR, density: IMG, kind: ATTR, category: DECL }),
    );
    expectInert(html);
    expect(html).not.toContain('onmouseover');
  });

  it('las clases válidas se conservan', () => {
    const html = slides(
      slideOf({ tone: 'accent', density: 'compact', category: 0 }),
    );
    expect(html).toContain(
      'class="slide slide-content tone-accent compact has-category"',
    );
  });

  it('eyebrow.mode y minutes', () => {
    const html = slides(
      slideOf({ eyebrow: { mode: IMG, minutes: IMG, text: 'x' } }),
    );
    expectInert(html);
    expect(html).not.toContain('data-mode="">');
    const ok = slides(slideOf({ eyebrow: { mode: 'inform', minutes: 5 } }));
    expect(ok).toContain('data-mode="inform"');
    expect(ok).toContain('5 min');
  });

  it('mode no toma claves heredadas del objeto', () => {
    expect(() =>
      slides(slideOf({ eyebrow: { mode: 'constructor' } })),
    ).not.toThrow();
    expect(slides(slideOf({ eyebrow: { mode: 'constructor' } }))).not.toContain(
      'data-mode="constructor"',
    );
  });

  it('titleSize y columnas del agenda', () => {
    const html = slides(
      slideOf({
        body: [
          { kind: 'heading', title: ['a'], titleSize: IMG },
          { kind: 'agenda', columns: IMG, items: [] },
        ],
      }),
    );
    expectInert(html);
  });

  it('el id de la slide sigue escapado', () => {
    expectInert(slides(slideOf({ id: IMG + ATTR })));
  });
});

describe('A6 cuadrícula', () => {
  const hostile = [IMG, DECL, 'NaN', Number.NaN, Number.POSITIVE_INFINITY, {}];
  it('col, row, span, rowSpan, columns y rows se vuelven números', () => {
    for (const v of hostile) {
      const html = slides(
        slideOf({
          columns: v,
          rows: v,
          body: [
            { kind: 'note', text: 'a', col: v, row: v, span: v, rowSpan: v },
            { kind: 'note', text: 'b', span: v },
          ],
        }),
        true,
      );
      expectInert(html);
      expect(html).not.toMatch(/NaN|Infinity|\[object/);
      expect(html).toMatch(/--cols:\d+;--rows:\d+;/);
      expect(html).not.toMatch(/cols-[^"\d]/);
    }
  });

  it('un rows enorme no explota', () => {
    const html = slides(slideOf({ rows: 1e9, body: [] }));
    const rows = /--rows:(\d+)/.exec(html)?.[1];
    expect(Number(rows)).toBeLessThanOrEqual(8);
  });

  it('un kind heredado del objeto no da span NaN', () => {
    expect(() => slides(slideOf({ body: [{ kind: 'constructor' }] }))).toThrow(
      /desconocido/i,
    );
  });
});

describe('B7-B8 tema y fuentes', () => {
  it('tokens del tema, variante y deck con cargas hostiles no se emiten', () => {
    const t: Theme = {
      ...theme,
      tokens: { h1: STYLE_END, h2: DECL, big: 'a} body{x:1' } as never,
      variants: {
        v: {
          name: 'v',
          tokens: { mid: `url(https://evil/x)`, small: '@import "x"' },
        },
      },
    };
    const html = full(
      slideOf({}),
      t,
      {},
      {
        variant: 'v',
        style: {
          tokens: { xs: '/* x */', 'font-sans': 'a\\;b', ease: 'a\nb' },
        },
      },
    );
    expectInert(html);
    expect(html).not.toContain('evil');
    expect(html).not.toContain('@import');
    expect(html).not.toContain('a} body');
  });

  it('claves de token que no son tokens se ignoran', () => {
    const html = full(
      slideOf({}),
      theme,
      {},
      {
        style: { tokens: { 'x: red; y': 'a', '--evil': 'b' } },
      },
    );
    expect(html).not.toContain('--x: red');
    expect(html).not.toContain('evil');
  });

  it('colores y categorías hostiles', () => {
    const t: Theme = {
      ...theme,
      colors: {
        ...theme.colors,
        light: { ...theme.colors.light, bg: STYLE_END, ink: DECL },
      },
      categories: [
        { id: 'a', name: 'A', light: STYLE_END, dark: DECL, print: IMG },
      ],
    };
    expectInert(full(slideOf({}), t));
  });

  it('los valores legítimos pasan', () => {
    const html = full(slideOf({}));
    expect(html).toContain('--h1: clamp(2.8rem, min(7.6cqw, 14cqh), 8rem);');
    expect(html).toContain(
      '--muted: color-mix(in srgb, var(--ink) 62%, var(--bg));',
    );
    expect(html).toContain('--font-sans: "Geist", -apple-system');
    expect(html).toContain('--bg: #fff;');
  });

  it('fuentes: family, weight, file y fontsPath hostiles', () => {
    const t: Theme = {
      ...theme,
      fonts: [
        {
          family: `x";}</style><script>alert(1)</script>`,
          weight: DECL,
          file: 'a");}x',
        },
        { family: 'Bueno', weight: 600, file: '../../etc/passwd' },
        { family: 'Ok Sans', weight: '200 800', file: 'ok-1.woff2' },
      ],
    };
    const html = full(slideOf({}), t, { fontsPath: `x");}</style>${IMG}` });
    expectInert(html);
    expect(html).not.toContain('passwd');
    expect(html).toContain('font-family: "Ok Sans"');
    expect(html).toContain('url("assets/fonts/ok-1.woff2")');
  });

  it('fontsPath válido se respeta', () => {
    expect(full(slideOf({}), theme, { fontsPath: 'fuentes/v1' })).toContain(
      'url("fuentes/v1/demo.woff2")',
    );
  });
});

describe('B9-B10 estilos por slide, ratio, categoría', () => {
  it('style.tokens de la slide', () => {
    const html = slides(
      slideOf({ style: { tokens: { h1: DECL, h2: ATTR, big: STYLE_END } } }),
    );
    expectInert(html);
  });

  it('un valor válido de la slide se conserva', () => {
    const html = slides(
      slideOf({ style: { tokens: { h1: 'clamp(1rem, 2vw, 3rem)' } } }),
    );
    expect(html).toContain('--h1: clamp(1rem, 2vw, 3rem);');
  });

  it('ratio de imagen y categoría de tarjeta', () => {
    const html = slides(
      slideOf({
        body: [
          { kind: 'image', src: 'a.png', alt: 'a', ratio: `1;${DECL}` },
          { kind: 'card', title: 't', category: DECL },
          { kind: 'card', title: 't', category: 0 },
        ],
      }),
    );
    expectInert(html);
    expect(html).toContain('--c:var(--cat-1);');
  });

  it('ratio válido', () => {
    expect(
      slides(
        slideOf({
          body: [{ kind: 'image', src: 'a.png', alt: 'a', ratio: '16 / 9' }],
        }),
      ),
    ).toContain('--ratio:16 / 9;');
  });
});

describe('B11 capas de fondo', () => {
  const layer = (extra: object) => ({
    src: 'assets/a.png',
    ratio: '1 / 1',
    x: 1,
    y: 1,
    width: 10,
    ...extra,
  });
  it('src, ratio, tint y números hostiles', () => {
    const html = slides(
      slideOf({
        background: [
          layer({
            src: `a.png);${DECL};x:url(b`,
            ratio: DECL,
            mode: 'silhouette',
            tint: `ink);${DECL}`,
          }),
          layer({ src: IMG, x: IMG, opacity: STYLE_END, width: DECL }),
        ],
      }),
    );
    expectInert(html);
    expect(html).not.toContain('url(a.png)');
  });

  it('la capa válida queda igual', () => {
    const html = slides(
      slideOf({
        background: [layer({ mode: 'silhouette', tint: 'accent' })],
      }),
    );
    expect(html).toContain('--src:url(assets/a.png)');
    expect(html).toContain('--tint:var(--accent)');
    expect(html).toContain('--ratio:1 / 1');
  });
});

describe('C16-C17 claves heredadas', () => {
  it('icon rechaza constructor, toString y __proto__', () => {
    for (const name of [
      'constructor',
      'toString',
      '__proto__',
      'hasOwnProperty',
    ])
      expect(() => icon(name)).toThrow(/desconocido/);
    expect(icon('clock')).toContain('<svg');
  });

  it('custom no resuelve claves heredadas', () => {
    for (const component of ['constructor', 'toString', '__proto__'])
      expect(() =>
        slides(slideOf({ body: [{ kind: 'custom', component }] })),
      ).toThrow(/no registrado/);
  });
});

describe('src de imágenes: solo archivos del deck y data:image', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  const BAD = [
    'https://x.org/a.png',
    'http://x.org/a.png',
    '//x.org/a.png',
    'javascript:alert(1)',
    'blob:https://x.org/uuid',
    '../a.png',
    'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'a b.png',
    'a(b).png',
    'a"b.png',
    "a'b.png",
  ];
  const layer = (src: string) => ({
    src,
    ratio: '1 / 1',
    x: 1,
    y: 1,
    width: 10,
  });

  it.each(BAD)('capa de fondo: no emite --src con %s', (src) => {
    const html = slides(slideOf({ background: [layer(src)] }));
    expect(html).not.toContain('--src');
    expect(html).not.toContain(src);
  });

  it.each(BAD)('image y qr: no emiten <img> con %s', (src) => {
    const html = slides(
      slideOf({
        body: [
          { kind: 'image', src, alt: 'a' },
          { kind: 'qr', src, alt: 'q', link: 'x.org' },
        ],
      }),
    );
    expect(html).not.toContain('<img');
    expect(html).not.toContain(src);
  });

  it('permite una ruta del deck y data:image en capas, image y qr', () => {
    const html = slides(
      slideOf({
        background: [layer('assets/a.png'), layer(PNG)],
        body: [
          { kind: 'image', src: 'assets/b.png', alt: 'a' },
          { kind: 'qr', src: PNG, alt: 'q', link: 'x.org' },
        ],
      }),
    );
    expect(html).toContain('--src:url(assets/a.png)');
    expect(html).toContain(`--src:url(${PNG})`);
    expect(html).toContain('src="assets/b.png"');
    expect(html).toContain(`src="${PNG}"`);
  });
});
