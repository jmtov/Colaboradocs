// @vitest-environment happy-dom

import { OverlayProvider, ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OptionButton from './OptionButton';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];
const ITEMS = [
  { id: '', title: 'Ninguna' },
  { id: '1', title: 'Uno' },
  { id: '2', title: 'Dos' },
];

function mount(value: string, onChange: (id: string) => void) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('[]')),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <OverlayProvider>
              <OptionButton
                title="Categoría"
                items={ITEMS}
                value={value}
                onChange={onChange}
              />
            </OverlayProvider>
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  return host.querySelector('button') as HTMLButtonElement;
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('OptionButton', () => {
  it('muestra la opción elegida, o la primera si el valor no existe', () => {
    expect(mount('2', () => {}).textContent).toContain('Dos');
    document.body.innerHTML = '';
    expect(mount('zzz', () => {}).textContent).toContain('Ninguna');
  });

  it('abre una hoja (no un select) y avisa de lo elegido', async () => {
    const onChange = vi.fn();
    const trigger = mount('', onChange);
    trigger.click();
    await wait();
    expect(document.querySelector('select')).toBeNull();
    const option = [
      ...document.querySelectorAll<HTMLButtonElement>('dialog[open] button'),
    ].find((item) => item.textContent?.trim().startsWith('Uno'));
    option?.click();
    await wait(300);
    expect(onChange).toHaveBeenCalledWith('1');
  });

  it('cerrar sin elegir no cambia nada', async () => {
    const onChange = vi.fn();
    mount('1', onChange).click();
    await wait();
    document
      .querySelector('dialog[open]')
      ?.dispatchEvent(new Event('cancel', { cancelable: true }));
    await wait(700);
    expect(onChange).not.toHaveBeenCalled();
  });
});
