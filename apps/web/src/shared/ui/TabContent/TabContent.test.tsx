// @vitest-environment happy-dom
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TabContent from './TabContent';

// happy-dom no carga el CSS: la duración se fija aquí.
vi.mock('@/shared/router/transition.utils', () => ({ transitionMs: () => 80 }));

const ORDER = { a: 0, b: 1, c: 2 };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let host: HTMLElement;

function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  const [current, setCurrent] = createSignal<'a' | 'b' | 'c'>('b');
  render(
    () => (
      <TabContent current={current()} order={ORDER}>
        {(shown) => <p>Sección {shown()}</p>}
      </TabContent>
    ),
    host,
  );
  return setCurrent;
}

afterEach(() => host.remove());

describe('TabContent', () => {
  it('al cambiar, la sección que sale sigue en pantalla mientras anima y luego entra la nueva', async () => {
    const setCurrent = mount();
    const box = () => host.firstElementChild as HTMLElement;
    expect(host.textContent).toBe('Sección b');
    expect(box().dataset.phase).toBe('idle');
    setCurrent('c');
    await wait(20);
    expect(box().dataset.phase).toBe('leaving');
    expect(host.textContent).toBe('Sección b');
    await wait(100);
    expect(host.textContent).toBe('Sección c');
    await wait(80);
    expect(box().dataset.phase).toBe('idle');
  });

  it('se desliza hacia donde queda el tab nuevo: derecha si está a la derecha, izquierda si no', async () => {
    const setCurrent = mount();
    const box = () => host.firstElementChild as HTMLElement;
    setCurrent('c');
    await wait(20);
    expect(box().dataset.dir).toBe('forward');
    await wait(220);
    setCurrent('a');
    await wait(20);
    expect(box().dataset.dir).toBe('back');
  });
});
