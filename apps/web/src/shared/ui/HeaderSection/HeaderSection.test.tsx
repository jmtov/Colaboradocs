// @vitest-environment happy-dom
import { createSignal, Show } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import HeaderSection from './HeaderSection';
import { BLUR_LAYER_COUNT } from './HeaderSection.constants';
import { hasHeaderSection, registerNotices } from './notices';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

function mount(ui: () => import('solid-js').JSX.Element) {
  const host = document.createElement('div');
  document.body.append(host);
  disposers.push(render(ui, host));
  return host;
}

describe('HeaderSection', () => {
  it('pone las barras de aviso encima del encabezado, juntos en una columna', () => {
    registerNotices(() => <div data-notices>avisos</div>);
    const host = mount(() => (
      <HeaderSection>
        <header>Encabezado</header>
      </HeaderSection>
    ));
    const section = host.firstElementChild;
    expect([...(section?.children ?? [])].map((el) => el.tagName)).toEqual([
      'DIV',
      'HEADER',
    ]);
    expect(section?.children[0]?.hasAttribute('data-notices')).toBe(true);
  });

  it('sin barras registradas, solo el encabezado', () => {
    registerNotices(() => null);
    const host = mount(() => (
      <HeaderSection>
        <header>Encabezado</header>
      </HeaderSection>
    ));
    expect(host.firstElementChild?.children).toHaveLength(1);
  });

  it('avisa si hay alguna sección en pantalla, y deja de avisar al salir', () => {
    const [shown, setShown] = createSignal(false);
    expect(hasHeaderSection()).toBe(false);
    mount(() => (
      <Show when={shown()}>
        <HeaderSection>
          <header>Encabezado</header>
        </HeaderSection>
      </Show>
    ));
    setShown(true);
    expect(hasHeaderSection()).toBe(true);
    setShown(false);
    expect(hasHeaderSection()).toBe(false);
  });

  it('con `floating` hay BLUR_LAYER_COUNT capas de blur, cada una con su `--layer` de 1 a N', () => {
    const host = mount(() => (
      <HeaderSection floating>
        <header>Encabezado</header>
      </HeaderSection>
    ));
    const fade = host.querySelector<HTMLElement>('[aria-hidden="true"]');
    expect(fade?.style.getPropertyValue('--layers')).toBe(
      String(BLUR_LAYER_COUNT),
    );
    const layers = [...(fade?.children ?? [])] as HTMLElement[];
    expect(layers).toHaveLength(BLUR_LAYER_COUNT);
    expect(layers.map((l) => l.style.getPropertyValue('--layer'))).toEqual(
      Array.from({ length: BLUR_LAYER_COUNT }, (_, i) => String(i + 1)),
    );
  });

  it('sin `floating` no hay capas de blur', () => {
    const host = mount(() => (
      <HeaderSection>
        <header>Encabezado</header>
      </HeaderSection>
    ));
    expect(host.querySelector('[aria-hidden="true"]')).toBeNull();
  });
});
