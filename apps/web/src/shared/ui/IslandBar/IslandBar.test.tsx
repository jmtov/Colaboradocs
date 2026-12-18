// @vitest-environment happy-dom

import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IslandBar from './IslandBar';
import { BIG_TITLE_SCROLL } from './IslandBar.constants';

const disposers: (() => void)[] = [];

function mount(props: Parameters<typeof IslandBar>[0]) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <IslandBar {...props} />, host));
  return host;
}

function scrollTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  window.dispatchEvent(new Event('scroll'));
}

/** El contenedor del título: el que lleva la clase `hidden` mientras no deba verse. */
const titleBox = (host: HTMLElement) =>
  host.querySelector<HTMLElement>('[class*="title"]');

beforeEach(() => scrollTo(0));

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

describe('IslandBar: título', () => {
  it('sin `titleAfterScroll` el título se ve siempre', () => {
    const host = mount({ title: 'Mi documento' });
    expect(titleBox(host)?.textContent).toBe('Mi documento');
    expect(titleBox(host)?.className).not.toContain('hidden');
  });

  it('con `titleAfterScroll` está oculto arriba y aparece pasados 200px de scroll', () => {
    expect(BIG_TITLE_SCROLL).toBe(200);
    const host = mount({ title: 'Mi documento', titleAfterScroll: true });
    expect(titleBox(host)?.className).toContain('hidden');
    scrollTo(BIG_TITLE_SCROLL);
    // Justo en el límite todavía se ve el título grande.
    expect(titleBox(host)?.className).toContain('hidden');
    scrollTo(BIG_TITLE_SCROLL + 1);
    expect(titleBox(host)?.className).not.toContain('hidden');
    scrollTo(0);
    expect(titleBox(host)?.className).toContain('hidden');
  });

  it('oculto sigue en el DOM (ocupa su lugar y los bloques no se mueven)', () => {
    const host = mount({ title: 'Mi documento', titleAfterScroll: true });
    expect(titleBox(host)?.textContent).toBe('Mi documento');
  });

  it('al desmontar deja de escuchar el scroll', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    mount({ title: 'x', titleAfterScroll: true });
    for (const dispose of disposers.splice(0)) dispose();
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    remove.mockRestore();
  });
});

describe('IslandBar: regreso', () => {
  it('con `href` es un enlace con su nombre accesible, y navega', () => {
    const host = mount({
      title: 't',
      back: { label: 'Volver a los documentos', href: '/' },
    });
    window.history.replaceState(null, '', '/otra');
    const link = host.querySelector('a[aria-label="Volver a los documentos"]');
    expect(link?.getAttribute('href')).toBe('/');
    (link as HTMLElement).click();
    expect(window.location.pathname).toBe('/');
  });

  it('con `onClick` es un botón que llama a la función, sin navegar', () => {
    const onClick = vi.fn();
    const host = mount({
      title: 't',
      back: { label: 'Volver al documento', onClick },
    });
    window.history.replaceState(null, '', '/d/x/editar');
    expect(host.querySelector('a')).toBeNull();
    host
      .querySelector<HTMLElement>('button[aria-label="Volver al documento"]')
      ?.click();
    expect(onClick).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/d/x/editar');
  });

  it('sin `href` ni `onClick` no hay botón de regreso', () => {
    const host = mount({
      title: 't',
      back: { label: 'Volver', href: undefined },
    });
    expect(host.querySelector('[aria-label="Volver"]')).toBeNull();
    expect(mountBare().querySelector('[aria-label]')).toBeNull();
  });
});

function mountBare() {
  return mount({ title: 't' });
}

describe('IslandBar: estado y acciones', () => {
  it('el estado va con role="status" y solo si lo hay', () => {
    expect(mountBare().querySelector('[role="status"]')).toBeNull();
    const host = mount({ title: 't', status: 'Sin conexión' });
    expect(host.querySelector('[role="status"]')?.textContent).toBe(
      'Sin conexión',
    );
  });

  it('las acciones van juntas en un bloque', () => {
    const host = mount({
      title: 't',
      actions: (
        <>
          <button type="button">Uno</button>
          <button type="button">Dos</button>
        </>
      ),
    });
    const [one, two] = [...host.querySelectorAll('button')];
    expect(one?.parentElement).toBe(two?.parentElement);
  });
});

describe('IslandBar: título en una línea', () => {
  it('el título se renderiza dentro del TextMarquee, sin partirse', () => {
    const host = mount({ title: 'Un título muy largo para la barra' });
    expect(titleBox(host)?.textContent).toBe(
      'Un título muy largo para la barra',
    );
    expect(
      titleBox(host)?.querySelector('[class*="text-marquee"]'),
    ).not.toBeNull();
  });

  it('el contenido interactivo del título sigue funcionando', () => {
    const onClick = vi.fn();
    const host = mount({
      title: (
        <button type="button" onClick={onClick}>
          Ajustes
        </button>
      ),
    });
    host.querySelector('button')?.click();
    expect(onClick).toHaveBeenCalledOnce();
  });
});
