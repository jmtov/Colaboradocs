// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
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
