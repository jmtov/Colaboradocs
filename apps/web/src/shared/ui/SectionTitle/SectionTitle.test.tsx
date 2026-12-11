// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import SectionTitle from './SectionTitle';

const disposers: (() => void)[] = [];

function mount(ui: () => import('solid-js').JSX.Element) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(ui, host));
  return host;
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('SectionTitle', () => {
  it('es un h2 por omisión y un h3 si se pide', () => {
    const host = mount(() => (
      <>
        <SectionTitle>Datos</SectionTitle>
        <SectionTitle as="h3">Descripción</SectionTitle>
      </>
    ));
    expect(host.querySelector('h2')?.textContent).toBe('Datos');
    expect(host.querySelector('h3')?.textContent).toBe('Descripción');
  });

  it('con `inset` lleva el margen lateral de una fila de campos; sin él, no', () => {
    const host = mount(() => (
      <>
        <SectionTitle inset>Datos</SectionTitle>
        <SectionTitle as="h3">Otro</SectionTitle>
      </>
    ));
    expect(host.querySelector('h2')?.hasAttribute('data-inset')).toBe(true);
    expect(host.querySelector('h3')?.hasAttribute('data-inset')).toBe(false);
  });
});
