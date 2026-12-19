import { TOKEN_DEFAULTS } from '@colaboradocs/deck-core';
import { describe, expect, it } from 'vitest';
import { PRINT_CSS } from '../document/print.constants';
import { BASE_CSS } from './base.constants';

/** Todos los selectores de la hoja llevan este prefijo (o `:where(...)` de él, que no suma especificidad). */
const ROOT = '.deck-root';

const block = (selector: string): string => {
  const start = BASE_CSS.indexOf(`\n${ROOT} ${selector} {`);
  expect(start, `no está la regla ${selector}`).toBeGreaterThan(-1);
  return BASE_CSS.slice(start, BASE_CSS.indexOf('}', start));
};

/** Los selectores de las reglas (también dentro de @media y @container), sin comentarios. */
function selectors(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found: string[] = [];
  const walk = (chunk: string) => {
    let i = 0;
    while (i < chunk.length) {
      const open = chunk.indexOf('{', i);
      if (open < 0) break;
      const head = chunk.slice(i, open).trim();
      let depth = 1;
      let end = open + 1;
      while (depth > 0 && end < chunk.length) {
        if (chunk[end] === '{') depth++;
        if (chunk[end] === '}') depth--;
        end++;
      }
      const inner = chunk.slice(open + 1, end - 1);
      if (head.startsWith('@media') || head.startsWith('@container'))
        walk(inner);
      else if (!head.startsWith('@')) found.push(...head.split(/,(?![^(]*\))/));
      i = end;
    }
  };
  walk(text);
  return found.map((s) => s.trim());
}

describe('raíz del deck', () => {
  it('toda regla cuelga de .deck-root: nada de :root, html, body ni * sueltos', () => {
    const loose = selectors(BASE_CSS).filter(
      (s) => !s.startsWith(ROOT) && !s.startsWith(`:where(${ROOT})`),
    );
    expect(loose).toEqual([]);
    expect(selectors(BASE_CSS).length).toBeGreaterThan(100);
  });

  it('la raíz es un contenedor y llena a su padre; no se hereda nada de la página', () => {
    const rule = BASE_CSS.slice(
      BASE_CSS.indexOf('\n.deck-root {'),
      BASE_CSS.indexOf('}', BASE_CSS.indexOf('\n.deck-root {')),
    );
    expect(rule).toContain('container-type: size');
    expect(rule).toContain('width: 100%');
    expect(rule).toContain('height: 100%');
    expect(rule).toContain('all: initial');
  });

  it('nada mide la pantalla: ni vh/vw/vmin ni position: fixed; las queries son de contenedor', () => {
    expect(BASE_CSS).not.toMatch(/\d(vh|vw|vmin|vmax|svh|dvh)\b/);
    expect(BASE_CSS).not.toContain('position: fixed');
    expect(BASE_CSS).not.toContain('@media screen');
    expect(BASE_CSS).not.toContain('@media (max-width');
    expect(BASE_CSS).toContain('@container (max-width: 860px)');
  });

  it('los keyframes llevan prefijo; no hay @page ni impresión en la hoja base', () => {
    const names = [...BASE_CSS.matchAll(/@keyframes\s+([\w-]+)/g)].map(
      (m) => m[1],
    );
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toMatch(/^deck-/);
    expect(BASE_CSS).not.toContain('@page');
    expect(BASE_CSS).not.toContain('@media print');
  });

  it('los tokens del tema no llevan unidades de pantalla ni el desplazamiento de las slides', () => {
    for (const [name, value] of Object.entries(TOKEN_DEFAULTS)) {
      expect(value, name).not.toMatch(/\d(vh|vw|vmin|vmax)\b/);
    }
    expect(TOKEN_DEFAULTS).not.toHaveProperty('slide-shift');
    expect(BASE_CSS).not.toContain('slide-shift');
    expect(BASE_CSS).not.toContain('is-past');
  });
});

describe('transiciones de variantes', () => {
  it('la duración es un token y la lista cubre tamaño, color y espacio', () => {
    expect(TOKEN_DEFAULTS['dur-vary']).toBeDefined();
    const vary = /--vary:([^;]+);/.exec(BASE_CSS)?.[1] ?? '';
    for (const prop of [
      'font-size',
      'color',
      'background-color',
      'border-color',
      'padding',
      'gap',
    ]) {
      expect(vary).toContain(prop);
    }
  });

  it('lo que ya tiene una transición propia (slide, entrada de bloques) suma la de variantes', () => {
    for (const selector of ['.slide', '[data-r]', '.is-active [data-r]']) {
      expect(block(selector), selector).toContain('var(--vary)');
    }
    expect(block('.slide *')).toContain('transition: var(--vary)');
  });

  it('la slide ya no se desliza ni se desvanece: lo hace el carril', () => {
    const slide = block('.slide');
    expect(slide).not.toContain('opacity');
    expect(slide).not.toContain('visibility');
    expect(slide).not.toContain('transform');
  });

  it('en impresión y con movimiento reducido no hay transición', () => {
    expect(PRINT_CSS).toContain(
      '.deck-root .slide, .deck-root .slide * { transition: none !important; }',
    );
    expect(BASE_CSS).toMatch(
      /prefers-reduced-motion: reduce\) \{\s*\.deck-root \{ --vary: color 0s; \}/,
    );
  });
});

describe('integridad del CSS base', () => {
  it('las llaves cuadran y las reglas dentro de @container conservan las suyas', () => {
    expect(BASE_CSS.split('{').length).toBe(BASE_CSS.split('}').length);
    expect(BASE_CSS).toContain(
      '  .deck-root .content { grid-template-columns: minmax(0, 1fr); }',
    );
    expect(PRINT_CSS.split('{').length).toBe(PRINT_CSS.split('}').length);
    expect(PRINT_CSS).toContain(
      '.deck-root .progress, .deck-root .hud, .deck-root .nav, .deck-root .controls { display: none !important; }',
    );
  });
});

describe('categoría de la slide', () => {
  it('colorea el filete, no el texto', () => {
    expect(BASE_CSS).toContain(
      '.deck-root .slide.has-category .rule { border-top-color: var(--c); }',
    );
    expect(BASE_CSS).not.toMatch(
      /\.has-category[^{]*\{[^}]*(?<![-\w])color: var\(--c\)/,
    );
  });
});

describe('carril de slides', () => {
  it('el carril se desplaza en horizontal con snap y cada slide es una página completa', () => {
    const track = block('.deck-track');
    expect(track).toContain('display: flex');
    expect(track).toContain('overflow-x: auto');
    expect(track).toContain('scroll-snap-type: x mandatory');
    expect(track).toContain('overscroll-behavior-x: contain');
    const slide = block('.slide');
    expect(slide).toContain('flex: none');
    expect(slide).toContain('width: 100%');
    expect(slide).toContain('height: 100%');
    expect(slide).toContain('scroll-snap-align: start');
    expect(slide).toContain('scroll-snap-stop: always');
  });
});

describe('slide con scroll cuando el contenido no cabe', () => {
  it('la slide se desplaza, sin recortar el principio: el contenido se centra con margen automático', () => {
    expect(block('.slide')).toContain('overflow-y: auto');
    expect(block('.slide')).not.toContain('justify-content: center');
    expect(block('.slide > .content')).toContain('margin-block: auto');
  });

  it('el fondo no se va con el scroll (sticky, sin ocupar sitio) y la navegación no tapa la slide', () => {
    expect(block('.bg')).toContain('position: sticky');
    expect(block('.nav')).toContain('pointer-events: none');
  });
});

describe('degradado al pie de la slide', () => {
  it('es del color de fondo de la slide, no atrapa clics y no sale al imprimir', () => {
    const fade = block('.slide::after');
    expect(fade).toContain('position: sticky');
    expect(fade).toContain('var(--bg)');
    expect(fade).toContain('pointer-events: none');
    expect(PRINT_CSS).toContain(
      '.deck-root .slide::before, .deck-root .slide::after { display: none !important; }',
    );
  });
});

describe('pie de la slide', () => {
  it('el speaker va fijo (junto al contador) y en papel se ancla a su página', () => {
    expect(block('.speaker')).toContain('position: sticky');
    expect(PRINT_CSS).toContain(
      '.deck-root .speaker { position: absolute !important;',
    );
  });
});

describe('cabecera de la slide', () => {
  it('el eyebrow va fijo arriba y el contenido se desvanece bajo él', () => {
    expect(block('.eyebrow')).toContain('position: sticky');
    expect(block('.slide::before')).toContain('var(--bg)');
    expect(block('.slide::before')).toContain('pointer-events: none');
  });

  it('lo fijo no ocupa sitio en el flujo: el eyebrow, el speaker y los degradados se compensan con márgenes', () => {
    for (const selector of [
      '.eyebrow',
      '.speaker',
      '.slide::before',
      '.slide::after',
      '.bg',
    ]) {
      expect(block(selector), selector).toMatch(/margin: calc\(/);
    }
  });
});

describe('piezas del HUD', () => {
  it('quedan dentro de la raíz, sobre el carril', () => {
    for (const selector of ['.progress', '.hud', '.controls', '.nav']) {
      expect(block(selector), selector).toContain('position: absolute');
    }
  });

  it('los controles se ven con el puntero arriba (clase de la raíz, no del body)', () => {
    expect(BASE_CSS).toContain('.deck-root.is-top .controls { opacity: 1;');
    expect(BASE_CSS).not.toContain('body.');
  });
});

describe('vista previa', () => {
  it('«ver celdas» y la vista previa son clases y atributos de la raíz, no del body', () => {
    expect(BASE_CSS).toContain('.deck-root.show-cells .content');
    expect(BASE_CSS).toContain('.deck-root[data-preview] .content > .cell');
  });
});

describe('eyebrow que no cabe', () => {
  it('el texto toma el resto de la línea, el tiempo no se parte y pasa a la línea de abajo si falta sitio', () => {
    expect(block('.eyebrow')).toContain('flex-wrap: wrap');
    expect(block('.eyebrow .t')).toContain('white-space: nowrap');
    expect(block('.mq')).toContain('flex: 1 1 8ch');
    expect(block('.mq')).toContain('overflow: hidden');
  });

  it('con «reducir movimiento» y al imprimir, el texto se parte en líneas en vez de deslizarse', () => {
    expect(BASE_CSS).toMatch(
      /prefers-reduced-motion: reduce\) \{[^@]*\.deck-root \.mq-text \{ white-space: normal; \}/,
    );
    expect(PRINT_CSS).toContain(
      '.deck-root .mq-copy { display: none; } .deck-root .mq-text { white-space: normal; }',
    );
  });
});

describe('speaker que no cabe', () => {
  it('toma el ancho entre el contador y el borde, sin partirse, y su texto se desliza', () => {
    expect(block('.speaker')).toContain('display: flex');
    expect(block('.speaker svg')).toContain('flex: none');
    // la misma altura que el contador: con el mismo `bottom`, texto y contador quedan en la misma línea
    expect(block('.speaker')).toContain('height: 1em');
    expect(block('.mq')).toContain('padding-block');
  });
});

describe('alineación del texto deslizante', () => {
  it('la pista es flex de bloque: en línea desalinearía el texto respecto a sus vecinos', () => {
    expect(block('.mq-track')).toContain('display: flex');
    expect(block('.mq-track')).not.toContain('inline-flex');
  });
});
