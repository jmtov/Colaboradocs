// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Tabs from './Tabs';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

function mount(props: { roomy?: boolean }) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <Tabs
          label="Vistas"
          current="b"
          tabs={[
            { key: 'a', label: 'Uno', href: '/a' },
            { key: 'b', label: 'Dos', href: '/b', count: 0 },
          ]}
          {...props}
        />
      ),
      host,
    ),
  );
  return host;
}

describe('Tabs', () => {
  it('son enlaces; el activo lleva aria-current y el número 0 se muestra', () => {
    const host = mount({});
    const links = [...host.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/a',
      '/b',
    ]);
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe(
      'Dos0',
    );
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe(
      'Vistas',
    );
  });

  it('el ancho mínimo es opcional', () => {
    const plain = mount({});
    expect(plain.querySelector('nav')?.hasAttribute('data-roomy')).toBe(false);
    const roomy = mount({ roomy: true });
    expect(roomy.querySelector('nav')?.hasAttribute('data-roomy')).toBe(true);
  });
});

/** happy-dom no calcula medidas: se fijan las del tab activo y de la barra. */
function measure(
  host: HTMLElement,
  box: { left: number; width: number; visible: number },
) {
  const nav = host.querySelector('nav') as HTMLElement;
  const active = nav.querySelector('[aria-current="page"]') as HTMLElement;
  Object.defineProperty(active, 'offsetLeft', {
    value: box.left,
    configurable: true,
  });
  Object.defineProperty(active, 'offsetWidth', {
    value: box.width,
    configurable: true,
  });
  Object.defineProperty(nav, 'clientWidth', {
    value: box.visible,
    configurable: true,
  });
  return nav;
}

describe('Tabs: el tab activo a la vista', () => {
  it('al cambiar el tamaño de la ventana no mueve el scroll de la página', () => {
    // En iOS Safari, colapsar la barra del navegador dispara `resize`: la página no debe saltar.
    const host = mount({});
    const scrollIntoView = vi.fn();
    const scrollTo = vi.fn();
    for (const link of host.querySelectorAll('a'))
      link.scrollIntoView = scrollIntoView;
    vi.stubGlobal('scrollTo', scrollTo);
    measure(host, { left: 0, width: 80, visible: 320 });
    window.dispatchEvent(new Event('resize'));
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('si el tab activo queda más allá del borde derecho, desliza la barra hasta mostrarlo', () => {
    const host = mount({});
    const nav = measure(host, { left: 300, width: 100, visible: 320 });
    window.dispatchEvent(new Event('resize'));
    expect(nav.scrollLeft).toBe(80);
  });

  it('si queda antes del borde izquierdo, desliza la barra hasta su inicio', () => {
    const host = mount({});
    const nav = measure(host, { left: 40, width: 100, visible: 320 });
    nav.scrollLeft = 200;
    window.dispatchEvent(new Event('resize'));
    expect(nav.scrollLeft).toBe(40);
  });

  it('si ya se ve entero, no mueve la barra', () => {
    const host = mount({});
    const nav = measure(host, { left: 40, width: 100, visible: 320 });
    window.dispatchEvent(new Event('resize'));
    expect(nav.scrollLeft).toBe(0);
  });
});
