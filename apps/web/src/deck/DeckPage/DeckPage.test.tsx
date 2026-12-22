// @vitest-environment happy-dom

import { defaultSlide } from '@colaboradocs/deck-core';
import {
  menuItems,
  menuTriggers,
  openMenu,
} from '@colaboradocs/review-ui/test/openMenus';
import { BUILTIN_THEMES } from '@colaboradocs/themes';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';
import { deckStore } from '../DeckEditorPage/features/deck/deck.store';

const admin = { id: 'r1', name: 'Ana', isAdmin: true, municipality: null };
const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

const theme = BUILTIN_THEMES[0];
if (!theme) throw new Error('falta el tema neutro');
const deck = {
  version: 1,
  id: 'charla',
  title: 'Mi charla',
  lang: 'es',
  theme: theme.id,
  slides: [defaultSlide('cover'), defaultSlide('cover'), defaultSlide('cover')],
};

function fakeApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/decks/charla') return json({ deck, theme, files: [] });
      if (url === '/api/themes') return json([theme]);
      if (url === '/api/admin/decks/charla/draft') {
        return json({ error: 'not_found' }, 404);
      }
      // Las fuentes del tema: el contenido no importa, solo que se puedan bajar.
      if (url.includes('/files/')) return new Response('x');
      return json({ error: 'not_found' }, 404);
    }),
  );
}

function go(path: string) {
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

beforeEach(() => {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: admin }),
  );
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  go('/');
  vi.unstubAllGlobals();
});

describe('DeckPage: ir al editor y volver, en la misma slide', () => {
  it('«atrás» de una presentación vuelve a la lista de presentaciones, no a los documentos', async () => {
    fakeApi();
    go('/p/charla');
    const host = mount();
    await wait(200);
    const back = host.querySelector(
      'a[aria-label="Volver a las presentaciones"]',
    );
    expect(back?.getAttribute('href')).toBe('/presentaciones');
    (back as HTMLElement).click();
    expect(window.location.pathname).toBe('/presentaciones');
  });

  it('el visor dibuja el deck inline, sin iframe, con la barra encima', async () => {
    fakeApi();
    go('/p/charla');
    const host = mount();
    await wait(200);
    expect(host.querySelector('iframe')).toBeNull();
    expect(host.querySelectorAll('.deck-root .slide')).toHaveLength(3);
  });

  it('«Editar» abre el editor en la slide con la que se abrió (?slide=N)', async () => {
    fakeApi();
    go('/p/charla?slide=2');
    const host = mount();
    await wait(200);
    [...host.querySelectorAll('button')]
      .find((item) => item.textContent?.includes('Editar'))
      ?.click();
    expect(window.location.pathname).toBe('/p/charla/editar');
    expect(window.location.search).toBe('?slide=2');
  });

  it('sin ?slide, «Editar» abre el editor en la primera', async () => {
    fakeApi();
    go('/p/charla');
    const host = mount();
    await wait(200);
    [...host.querySelectorAll('button')]
      .find((item) => item.textContent?.includes('Editar'))
      ?.click();
    expect(window.location.search).toBe('?slide=1');
  });

  it('una imagen con dirección no permitida es un aviso: el deck se dibuja (sin esa imagen)', async () => {
    fakeApi();
    const slide = defaultSlide('cover');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (body: unknown, status = 200) =>
          new Response(JSON.stringify(body), { status });
        if (url === '/api/space') return json({ name: 'Mi espacio' });
        if (url === '/api/decks/charla')
          return json({
            deck: {
              ...deck,
              slides: [
                {
                  ...slide,
                  background: [
                    {
                      src: 'https://x.org/a.png',
                      ratio: '1 / 1',
                      x: 50,
                      y: 50,
                      width: 40,
                    },
                  ],
                },
              ],
            },
            theme,
            files: [],
          });
        if (url.includes('/files/')) return new Response('x');
        return json({ error: 'not_found' }, 404);
      }),
    );
    go('/p/charla');
    const host = mount();
    await wait(200);
    expect(host.querySelectorAll('.deck-root .slide')).toHaveLength(1);
    expect(host.innerHTML).not.toContain('x.org');
  });

  it('un deck que no valida se muestra como error de carga, no se dibuja', async () => {
    fakeApi();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (body: unknown, status = 200) =>
          new Response(JSON.stringify(body), { status });
        if (url === '/api/space') return json({ name: 'Mi espacio' });
        if (url === '/api/decks/charla')
          return json({ deck: { ...deck, slides: 'mal' }, theme, files: [] });
        return json({ error: 'not_found' }, 404);
      }),
    );
    go('/p/charla');
    const host = mount();
    await wait(200);
    expect(host.querySelector('.deck-root')).toBeNull();
  });

  it('el editor abre en la slide de ?slide=N, y «Volver a la presentación» vuelve a ella', async () => {
    fakeApi();
    go('/p/charla/editar?slide=3');
    const host = mount();
    await wait(300);
    expect(deckStore.slideIndex()).toBe(2);
    deckStore.select(1);
    [...host.querySelectorAll('button')]
      .find((item) =>
        item.getAttribute('aria-label')?.startsWith('Volver a la presentación'),
      )
      ?.click();
    await wait(100);
    expect(window.location.pathname).toBe('/p/charla');
    expect(window.location.search).toBe('?slide=2');
  });

  it('sin ?slide, el editor abre en la primera', async () => {
    fakeApi();
    go('/p/charla/editar');
    mount();
    await wait(300);
    expect(deckStore.slideIndex()).toBe(0);
  });

  describe('la barra del editor', () => {
    beforeEach(() => {
      Object.assign(HTMLElement.prototype, {
        togglePopover() {},
        showPopover() {},
        hidePopover() {},
      });
    });

    const buttonsNamed = (host: HTMLElement, text: string) => {
      // los de la barra, más las opciones de su menú «Opciones», abierto de nuevo
      const trigger = menuTriggers(host).find(
        (item) => item.getAttribute('aria-label') === 'Opciones',
      );
      const items = trigger ? menuItems(openMenu(trigger)) : [];
      const bar = [...host.querySelectorAll('button')].filter(
        (item) => !item.closest('[data-part="menu"]'),
      );
      // Los botones de la barra son de ícono: se llaman por su `aria-label`; las opciones, por su texto.
      return [...bar, ...items].filter((item) =>
        (item.getAttribute('aria-label') ?? item.textContent)
          ?.trim()
          .startsWith(text),
      );
    };

    it('Importar, Exportar, Descartar y Ver celdas viven en el menú «Opciones», no sueltos en la barra', async () => {
      fakeApi();
      go('/p/charla/editar');
      const host = mount();
      await wait(300);
      expect(buttonsNamed(host, 'Opciones')).toHaveLength(1);
      for (const name of [
        'Importar JSON',
        'Exportar JSON',
        'Descartar cambios',
        'Ver celdas',
      ]) {
        const found = buttonsNamed(host, name);
        expect(found, name).toHaveLength(1);
        expect(found[0]?.closest('[popover]'), name).not.toBeNull();
      }
      // Lo que se usa todo el rato sigue a la vista.
      for (const name of [
        'Deshacer',
        'Rehacer',
        'Publicar',
        'Volver a la presentación',
      ]) {
        expect(
          buttonsNamed(host, name)[0]?.closest('[popover]'),
          name,
        ).toBeNull();
      }
    });

    it('sin botón «Inicio»: la barra solo vuelve a la presentación', async () => {
      fakeApi();
      go('/p/charla/editar');
      const host = mount();
      await wait(300);
      expect(buttonsNamed(host, 'Inicio')).toHaveLength(0);
      expect(buttonsNamed(host, 'Ver presentación')).toHaveLength(0);
      expect(buttonsNamed(host, 'Volver a la presentación')).toHaveLength(1);
    });

    it('todas las opciones de «Opciones» llevan ícono', async () => {
      fakeApi();
      go('/p/charla/editar');
      const host = mount();
      await wait(300);
      for (const name of [
        'Configuración de la presentación',
        'Ver celdas',
        'Importar JSON',
        'Exportar JSON',
        'Descartar cambios',
      ]) {
        const item = buttonsNamed(host, name)[0];
        expect(item?.querySelector('svg'), name).not.toBeNull();
      }
    });

    it('el título se cambia en la configuración: se ve en la barra y queda en el deck', async () => {
      fakeApi();
      go('/p/charla/editar');
      const host = mount();
      await wait(300);
      buttonsNamed(host, 'Configuración de la presentación')[0]?.click();
      await wait(120);
      const field = document.querySelector<HTMLInputElement>('dialog input');
      if (!field) throw new Error('falta el campo de título');
      expect(field.value).toBe('Mi charla');
      field.value = 'Charla de cierre';
      field.dispatchEvent(new InputEvent('input', { bubbles: true }));
      await wait();
      expect(deckStore.deck.title).toBe('Charla de cierre');
      expect(host.querySelector('header')?.textContent).toContain(
        'Charla de cierre',
      );
      // En blanco no se puede publicar: cuenta como problema.
      field.value = '   ';
      field.dispatchEvent(new InputEvent('input', { bubbles: true }));
      await wait();
      expect(deckStore.issues().map((issue) => issue.path)).toContain('title');
    });

    it('«Ver celdas» se marca con un visto al activarlo', async () => {
      fakeApi();
      go('/p/charla/editar');
      const host = mount();
      await wait(300);
      const item = buttonsNamed(host, 'Ver celdas')[0];
      if (!item) throw new Error('falta Ver celdas');
      expect(item.getAttribute('aria-pressed')).not.toBe('true');
      item.click();
      await wait();
      expect(
        buttonsNamed(host, 'Ver celdas')[0]?.getAttribute('aria-pressed'),
      ).toBe('true');
    });

    it('Tema y variante ya no están en la barra: se eligen en «Configuración de la presentación», en una hoja', async () => {
      fakeApi();
      go('/p/charla/editar');
      const host = mount();
      await wait(300);
      // La barra no tiene selectores de tema ni de variante.
      expect(host.querySelector('header select')).toBeNull();
      const open = buttonsNamed(host, 'Configuración de la presentación')[0];
      if (!open) throw new Error('falta la opción de configuración');
      open.click();
      await wait(120);
      // Nada de <select> nativo: cada uno es una fila que abre una hoja.
      expect(document.querySelectorAll('dialog select')).toHaveLength(0);
      const labels = [
        ...document.querySelectorAll('dialog [data-part="field-row-label"]'),
      ].map((item) => item.textContent);
      expect(labels).toEqual(['Título', 'Tema', 'Variante']);
    });
  });
});
