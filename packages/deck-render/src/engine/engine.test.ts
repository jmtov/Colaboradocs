// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deckRootHtml } from '../document/root.utils';
import { createDeckEngine } from './engine';
import type { DeckEngine, DeckEngineOptions } from './engine.types';

const slideHtml = (n: number, extra = '') =>
  `<section class="slide" id="s${n}"><div class="content"><div class="cell" data-block="0" data-cell="C1·F1"><p>Slide ${n}</p><button type="button" class="cell-delete">x</button></div>${extra}</div></section>`;

function mount(
  slides: string[],
  options: DeckEngineOptions & { toggle?: boolean } = {},
): { root: HTMLElement; engine: DeckEngine } {
  document.body.innerHTML = deckRootHtml(slides, {
    preview: options.preview,
    themeToggle: options.toggle,
  });
  const root = document.querySelector<HTMLElement>('.deck-root');
  if (!root) throw new Error('sin raíz');
  return { root, engine: createDeckEngine(root, options) };
}

const THREE = [slideHtml(1), slideHtml(2), slideHtml(3)];
const key = (root: HTMLElement, k: string, init: KeyboardEventInit = {}) =>
  root.dispatchEvent(
    new KeyboardEvent('keydown', { key: k, bubbles: true, ...init }),
  );
const active = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('.slide')).findIndex((s) =>
    s.classList.contains('is-active'),
  );

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('createDeckEngine: arranque', () => {
  it('activa la primera slide, pone el contador y no avisa de la de arranque', () => {
    const onSlide = vi.fn();
    const { root, engine } = mount(THREE, { onSlide });
    expect(engine.count()).toBe(3);
    expect(engine.index()).toBe(0);
    expect(active(root)).toBe(0);
    expect(root.querySelector('.deck-counter')?.textContent).toBe('01 / 03');
    const slides = root.querySelectorAll('.slide');
    expect(slides[0]?.getAttribute('aria-hidden')).toBe('false');
    expect(slides[1]?.getAttribute('aria-hidden')).toBe('true');
    expect(slides[1]?.hasAttribute('inert')).toBe(true);
    expect(slides[0]?.hasAttribute('inert')).toBe(false);
    expect(onSlide).not.toHaveBeenCalled();
    engine.destroy();
  });

  it('puede arrancar en otra slide', () => {
    const { root, engine } = mount(THREE, { initialIndex: 2 });
    expect(engine.index()).toBe(2);
    expect(active(root)).toBe(2);
    engine.destroy();
  });

  it('sin carril lanza un error claro', () => {
    document.body.innerHTML = '<div class="deck-root"></div>';
    const root = document.querySelector<HTMLElement>('.deck-root');
    if (!root) throw new Error('sin raíz');
    expect(() => createDeckEngine(root)).toThrow(/carril/);
  });
});

describe('createDeckEngine: navegación', () => {
  it('go cambia la slide, el contador, la barra y avisa por onSlide', () => {
    const onSlide = vi.fn();
    const { root, engine } = mount(THREE, { onSlide });
    engine.go(1, { instant: true });
    expect(engine.index()).toBe(1);
    expect(active(root)).toBe(1);
    expect(root.querySelector('.deck-counter')?.textContent).toBe('02 / 03');
    expect(root.querySelector<HTMLElement>('.deck-bar')?.style.transform).toBe(
      `scaleX(${2 / 3})`,
    );
    expect(onSlide).toHaveBeenCalledExactlyOnceWith(1);
    engine.destroy();
  });

  it('go se limita al rango y no repite el aviso si ya está ahí', () => {
    const onSlide = vi.fn();
    const { engine } = mount(THREE, { onSlide });
    engine.go(99);
    expect(engine.index()).toBe(2);
    engine.go(2);
    engine.go(-5);
    expect(engine.index()).toBe(0);
    expect(onSlide.mock.calls).toEqual([[2], [0]]);
    engine.destroy();
  });

  it('el teclado, desde la raíz, avanza y vuelve; Home y End van a los extremos', () => {
    const { root, engine } = mount(THREE);
    key(root, 'ArrowRight');
    expect(engine.index()).toBe(1);
    key(root, ' ');
    expect(engine.index()).toBe(2);
    key(root, 'ArrowRight');
    expect(engine.index()).toBe(2);
    key(root, 'Backspace');
    expect(engine.index()).toBe(1);
    key(root, 'End');
    expect(engine.index()).toBe(2);
    key(root, 'Home');
    expect(engine.index()).toBe(0);
    engine.destroy();
  });

  it('el teclado no se toma con modificadores ni dentro de un campo de texto', () => {
    const { root, engine } = mount(THREE, {});
    key(root, 'ArrowRight', { metaKey: true });
    expect(engine.index()).toBe(0);
    const input = document.createElement('input');
    root.append(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect(engine.index()).toBe(0);
    engine.destroy();
  });

  it('el teclado de fuera de la raíz no llega al deck', () => {
    const { engine } = mount(THREE);
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(engine.index()).toBe(0);
    engine.destroy();
  });

  it('los botones siguiente y anterior, y el clic en la slide, pasan de slide', () => {
    const { root, engine } = mount(THREE);
    root.querySelector<HTMLElement>('.deck-next')?.click();
    expect(engine.index()).toBe(1);
    root.querySelector<HTMLElement>('.deck-prev')?.click();
    expect(engine.index()).toBe(0);
    root.querySelector<HTMLElement>('p')?.click();
    expect(engine.index()).toBe(1);
    engine.destroy();
  });

  it('un clic en un botón o un enlace de la slide no pasa de slide', () => {
    const { root, engine } = mount([
      slideHtml(1, '<a href="#x" class="l">enlace</a>'),
      slideHtml(2),
    ]);
    root.querySelector<HTMLElement>('.l')?.click();
    expect(engine.index()).toBe(0);
    engine.destroy();
  });

  it('en la vista previa el clic no pasa de slide', () => {
    const { root, engine } = mount(THREE, { preview: true });
    root.querySelector<HTMLElement>('p')?.click();
    expect(engine.index()).toBe(0);
    engine.destroy();
  });
});

describe('createDeckEngine: tema', () => {
  it('alterna el modo en la raíz y lo guarda con la clave pedida', () => {
    const { root, engine } = mount(THREE, {
      baseMode: 'light',
      themeKey: 'mi-deck-tema',
    });
    key(root, 't');
    expect(root.dataset.theme).toBe('dark');
    expect(localStorage.getItem('mi-deck-tema')).toBe('dark');
    expect(localStorage.getItem('theme')).toBeNull();
    root.querySelector<HTMLElement>('.deck-theme')?.click();
    expect(root.dataset.theme).toBe('light');
    engine.destroy();
  });

  it('por omisión la clave es deck-theme, y el modo guardado se aplica al arrancar', () => {
    localStorage.setItem('deck-theme', 'dark');
    const { root, engine } = mount(THREE, { baseMode: 'light' });
    expect(root.dataset.theme).toBe('dark');
    key(root, 't');
    expect(localStorage.getItem('deck-theme')).toBe('light');
    engine.destroy();
  });

  it('sin botón de tema el deck no cambia de modo', () => {
    localStorage.setItem('deck-theme', 'dark');
    const { root, engine } = mount(THREE, { themeToggle: false });
    expect(root.dataset.theme).toBeUndefined();
    key(root, 't');
    expect(root.dataset.theme).toBeUndefined();
    engine.destroy();
  });
});

describe('createDeckEngine: reemplazar una slide', () => {
  it('conserva la clase activa y el estado de las vecinas, sin recargar', () => {
    const { root, engine } = mount(THREE);
    engine.go(1, { instant: true });
    engine.replaceSlide(1, slideHtml(2, '<p class="nuevo">nuevo</p>'));
    const slides = root.querySelectorAll('.slide');
    expect(slides).toHaveLength(3);
    expect(slides[1]?.querySelector('.nuevo')).not.toBeNull();
    expect(slides[1]?.classList.contains('is-active')).toBe(true);
    expect(slides[1]?.hasAttribute('inert')).toBe(false);
    expect(slides[0]?.hasAttribute('inert')).toBe(true);
    engine.replaceSlide(0, slideHtml(1, '<p class="otra">otra</p>'));
    expect(root.querySelectorAll('.slide')[0]?.hasAttribute('inert')).toBe(
      true,
    );
    engine.go(2, { instant: true });
    expect(active(root)).toBe(2);
    engine.destroy();
  });

  it('un índice que no existe o un HTML vacío no hacen nada', () => {
    const { root, engine } = mount(THREE);
    engine.replaceSlide(9, slideHtml(9));
    engine.replaceSlide(0, '   ');
    expect(root.querySelectorAll('.slide')).toHaveLength(3);
    engine.destroy();
  });
});

describe('createDeckEngine: vista previa', () => {
  const click = (el: Element | null) =>
    el?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

  it('pulsar un bloque, el «+» o «eliminar» avisa por callbacks', () => {
    const onBlock = vi.fn();
    const onAdd = vi.fn();
    const onDelete = vi.fn();
    const { root, engine } = mount(
      [
        slideHtml(
          1,
          '<div class="cell add"><button type="button" class="add-cell" data-add-col="2" data-add-row="3">+</button></div>',
        ),
      ],
      { preview: true, onBlock, onAdd, onDelete },
    );
    click(root.querySelector('.cell[data-block] p'));
    expect(onBlock).toHaveBeenCalledExactlyOnceWith(0);
    click(root.querySelector('.add-cell'));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({ col: 2, row: 3 });
    click(root.querySelector('.cell-delete'));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith(0);
    // eliminar no cuenta además como pulsar el bloque
    expect(onBlock).toHaveBeenCalledTimes(1);
    engine.destroy();
  });

  it('el puntero sobre un bloque avisa una vez, y al salir avisa null', () => {
    const onHover = vi.fn();
    const { root, engine } = mount(THREE, { preview: true, onHover });
    const over = (el: Element | null) =>
      el?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    over(root.querySelector('.cell[data-block] p'));
    over(root.querySelector('.cell[data-block]'));
    over(root.querySelector('.deck-track'));
    expect(onHover.mock.calls).toEqual([[0], [null]]);
    engine.destroy();
  });

  it('marca la vista previa en la raíz y dibuja celdas y resalta bloques a pedido', () => {
    const { root, engine } = mount(THREE, { preview: true });
    expect(root.hasAttribute('data-preview')).toBe(true);
    engine.setCells(true);
    expect(root.classList.contains('show-cells')).toBe(true);
    engine.setCells(false);
    expect(root.classList.contains('show-cells')).toBe(false);
    engine.highlight(0);
    expect(root.querySelector('.slide.is-active .cell.hl')).not.toBeNull();
    engine.highlight(null);
    expect(root.querySelector('.cell.hl')).toBeNull();
    engine.destroy();
  });

  it('prueba variantes de la slide actual y las deshace con reset', () => {
    const { root, engine } = mount(THREE, { preview: true });
    const slide = root.querySelector('.slide.is-active') as HTMLElement;
    engine.setPreview({ tone: 'inverse' });
    engine.setPreview({ density: 'compact' });
    engine.setPreview({ category: 1 });
    expect(slide.classList.contains('tone-inverse')).toBe(true);
    expect(slide.classList.contains('compact')).toBe(true);
    expect(slide.classList.contains('has-category')).toBe(true);
    expect(slide.style.getPropertyValue('--c')).toBe('var(--cat-2)');
    engine.setPreview({ category: null });
    expect(slide.classList.contains('has-category')).toBe(false);
    engine.setPreview({ reset: true });
    expect(slide.classList.contains('tone-inverse')).toBe(false);
    expect(slide.classList.contains('compact')).toBe(false);
    expect(slide.classList.contains('is-active')).toBe(true);
    engine.destroy();
  });

  it('fuera de la vista previa, esos métodos no hacen nada', () => {
    const { root, engine } = mount(THREE);
    engine.setCells(true);
    engine.highlight(0);
    expect(root.classList.contains('show-cells')).toBe(false);
    expect(root.querySelector('.cell.hl')).toBeNull();
    engine.destroy();
  });
});

describe('createDeckEngine: cuentas regresivas', () => {
  it('muestran lo que falta cada segundo y se limpian con destroy', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    const { root, engine } = mount([
      slideHtml(
        1,
        '<span class="countdown" hidden data-target="2026-01-01T11:00:00Z" data-label="Faltan"></span>',
      ),
    ]);
    const cd = root.querySelector<HTMLElement>('.countdown');
    expect(cd?.hidden).toBe(false);
    expect(cd?.textContent).toBe('Faltan 01:00:00');
    vi.advanceTimersByTime(2000);
    expect(cd?.textContent).toBe('Faltan 00:59:58');
    engine.destroy();
    vi.advanceTimersByTime(5000);
    expect(cd?.textContent).toBe('Faltan 00:59:58');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('createDeckEngine: destroy', () => {
  it('quita todo lo que registró: eventos, temporizadores e intervalos', () => {
    vi.useFakeTimers();
    document.body.innerHTML = deckRootHtml(THREE, { preview: true });
    const root = document.querySelector<HTMLElement>(
      '.deck-root',
    ) as HTMLElement;
    const track = root.querySelector('.deck-track') as HTMLElement;
    const live = new Map<string, number>();
    const spy = (target: EventTarget, name: string) => {
      const add = target.addEventListener.bind(target);
      const remove = target.removeEventListener.bind(target);
      target.addEventListener = ((type: string, fn: never, opts: never) => {
        live.set(`${name}:${type}`, (live.get(`${name}:${type}`) ?? 0) + 1);
        add(type, fn, opts);
      }) as typeof target.addEventListener;
      target.removeEventListener = ((type: string, fn: never, opts: never) => {
        live.set(`${name}:${type}`, (live.get(`${name}:${type}`) ?? 0) - 1);
        remove(type, fn, opts);
      }) as typeof target.removeEventListener;
    };
    spy(root, 'root');
    spy(track, 'track');
    spy(document, 'document');
    spy(window, 'window');
    const onSlide = vi.fn();
    const engine = createDeckEngine(root, { preview: true, onSlide });
    expect([...live.keys()].length).toBeGreaterThan(5);
    // el motor no registra nada fuera de su raíz
    expect(
      [...live.keys()].filter((k) => /^(document|window):/.test(k)),
    ).toEqual([]);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    engine.destroy();
    expect([...live.entries()].filter(([, n]) => n !== 0)).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
    // y ya no responde
    key(root, 'ArrowRight');
    engine.go(2);
    expect(onSlide).not.toHaveBeenCalled();
    engine.destroy();
  });
});
