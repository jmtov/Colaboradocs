// @vitest-environment happy-dom
import { MAX_LABELS_PER_ITEM } from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import LabelPicker from './LabelPicker';

const GROUPS = [
  { id: 'g1', name: 'Áreas' },
  { id: 'g2', name: 'Proyectos' },
];
const OPTIONS = [
  { id: 'a', name: 'Comunicaciones', groupId: 'g1' },
  { id: 'b', name: 'Tecnología', groupId: 'g1' },
  { id: 'c', name: 'Plan 2027', groupId: 'g2' },
  { id: 'd', name: 'Suelta', groupId: null },
];

let host: HTMLElement;
let selected: () => string[];

function mount(options = OPTIONS, groups = GROUPS, initial: string[] = []) {
  host = document.createElement('div');
  document.body.appendChild(host);
  const [value, setValue] = createSignal(initial);
  selected = value;
  render(
    () => (
      <LabelPicker
        options={options}
        groups={groups}
        selected={value()}
        onChange={setValue}
      />
    ),
    host,
  );
}

const box = (name: string) =>
  [...host.querySelectorAll('label')]
    .find((item) => item.textContent?.trim() === name)
    ?.querySelector('input');
const names = () =>
  [...host.querySelectorAll('label')].map((item) => item.textContent?.trim());
const type = (text: string) => {
  const input = host.querySelector<HTMLInputElement>('input[type="search"]');
  if (!input) throw new Error('sin buscador');
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

afterEach(() => {
  host.remove();
});

describe('LabelPicker', () => {
  it('ordena las etiquetas por grupo, con las que no tienen grupo al final', () => {
    mount();
    expect([...host.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Áreas',
      'Proyectos',
      'Sin grupo',
    ]);
    expect(names()).toEqual([
      'Comunicaciones',
      'Tecnología',
      'Plan 2027',
      'Suelta',
    ]);
  });

  it('sin grupos no pone encabezados', () => {
    mount(
      OPTIONS.map((label) => ({ ...label, groupId: null })),
      [],
    );
    expect(host.querySelector('h3')).toBeNull();
    expect(names()).toHaveLength(4);
  });

  it('el buscador filtra sin importar mayúsculas ni acentos y esconde los grupos sin coincidencias', () => {
    mount();
    type('TECNOLOGIA');
    expect(names()).toEqual(['Tecnología']);
    expect([...host.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Áreas',
    ]);
    type('zzz');
    expect(host.textContent).toContain('Ninguna etiqueta coincide');
  });

  it('marca y desmarca; lo elegido se conserva al buscar', () => {
    mount();
    box('Tecnología')?.click();
    type('plan');
    box('Plan 2027')?.click();
    expect(selected()).toEqual(['b', 'c']);
    type('');
    expect(box('Tecnología')?.checked).toBe(true);
    box('Tecnología')?.click();
    expect(selected()).toEqual(['c']);
  });

  it('al llegar al tope deshabilita las demás, pero deja desmarcar', () => {
    const many = Array.from(
      { length: MAX_LABELS_PER_ITEM + 2 },
      (_, index) => ({
        id: `l${index}`,
        name: `Etiqueta ${index}`,
        groupId: null,
      }),
    );
    mount(
      many,
      [],
      many.slice(0, MAX_LABELS_PER_ITEM).map((label) => label.id),
    );
    expect(box(`Etiqueta ${MAX_LABELS_PER_ITEM}`)?.disabled).toBe(true);
    expect(box('Etiqueta 0')?.disabled).toBe(false);
    box('Etiqueta 0')?.click();
    expect(box(`Etiqueta ${MAX_LABELS_PER_ITEM}`)?.disabled).toBe(false);
  });
});
