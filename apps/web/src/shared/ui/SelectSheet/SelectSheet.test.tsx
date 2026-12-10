// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openMenus } from '@/shared/test/openMenus';
import SelectSheet from './SelectSheet';
import type { SelectItem, SelectSheetProps } from './SelectSheet.types';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

const items = (n: number): SelectItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, title: `Persona ${i}` }));

function mount(extra: Partial<SelectSheetProps> = {}) {
  const close = vi.fn();
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <SelectSheet
          open
          title="Responsable"
          items={items(3)}
          selection="single"
          selected={[]}
          close={close}
          onClose={() => {}}
          {...extra}
        />
      ),
      host,
    ),
  );
  return { host, close };
}

const buttons = (host: HTMLElement) => [
  ...host.querySelectorAll<HTMLButtonElement>('[data-select-list] button'),
];
const boxes = (host: HTMLElement) => [
  ...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
];
const footer = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll('button')].find((b) =>
    b.textContent?.trim().startsWith(text),
  ) as HTMLButtonElement | undefined;

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('SelectSheet', () => {
  it('única, al tocar: elige y cierra; «Nadie» cierra con la lista vacía; sin pie', async () => {
    const { host, close } = mount({ noneLabel: 'Nadie', selected: ['p1'] });
    await wait();
    expect(buttons(host).map((b) => b.textContent?.trim())).toEqual([
      'Nadie',
      'Persona 0',
      'Persona 1',
      'Persona 2',
    ]);
    expect(footer(host, 'Aplicar')).toBeUndefined();
    buttons(host)[3]?.click();
    expect(close).toHaveBeenLastCalledWith(['p2']);
    buttons(host)[0]?.click();
    expect(close).toHaveBeenLastCalledWith([]);
  });

  it('única con confirmación: tocar solo marca; «Aplicar» cierra con lo marcado', async () => {
    const { host, close } = mount({ mode: 'confirm' });
    await wait();
    buttons(host)[1]?.click();
    await wait();
    expect(close).not.toHaveBeenCalled();
    expect(buttons(host)[1]?.getAttribute('aria-pressed')).toBe('true');
    footer(host, 'Aplicar')?.click();
    expect(close).toHaveBeenCalledWith(['p1']);
  });

  it('múltiple: casillas, confirmación por omisión, tope y «Quitar»', async () => {
    const { host, close } = mount({
      selection: 'multiple',
      selected: ['p0'],
      max: 2,
    });
    await wait();
    expect(boxes(host).map((b) => b.checked)).toEqual([true, false, false]);
    boxes(host)[1]?.click();
    await wait();
    // Con el tope alcanzado, la que falta se deshabilita.
    expect(boxes(host)[2]?.disabled).toBe(true);
    footer(host, 'Aplicar')?.click();
    expect(close).toHaveBeenCalledWith(['p0', 'p1']);
    footer(host, 'Quitar')?.click();
    await wait();
    expect(boxes(host).map((b) => b.checked)).toEqual([false, false, false]);
  });

  it('múltiple al tocar: avisa en cada toque y no lleva pie', async () => {
    const onChange = vi.fn();
    const { host } = mount({ selection: 'multiple', mode: 'tap', onChange });
    await wait();
    boxes(host)[0]?.click();
    boxes(host)[2]?.click();
    expect(onChange).toHaveBeenLastCalledWith(['p0', 'p2']);
    expect(footer(host, 'Aplicar')).toBeUndefined();
  });

  it('el buscador aparece solo con más de 5 elementos', async () => {
    const few = mount({ items: items(5) });
    await wait();
    expect(few.host.querySelector('input[type="search"]')).toBeNull();
    const many = mount({ items: items(6) });
    await wait();
    const search = many.host.querySelector<HTMLInputElement>(
      'input[type="search"]',
    );
    expect(search).not.toBeNull();
    if (!search) return;
    search.value = 'persona 4';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await wait();
    expect(buttons(many.host).map((b) => b.textContent?.trim())).toEqual([
      'Persona 4',
    ]);
  });

  it('muestra descripción, etiqueta y grupos con su título', async () => {
    const { host } = mount({
      description: 'Quién la hace.',
      groups: [{ id: 'g', title: 'Equipo' }],
      items: [
        {
          id: 'a',
          title: 'Ana',
          tag: 'La Ceja',
          description: 'Redes',
          groupId: 'g',
        },
        { id: 'b', title: 'Luis' },
      ],
    });
    await wait();
    expect(host.textContent).toContain('Quién la hace.');
    expect(host.textContent).toContain('La Ceja');
    expect(host.textContent).toContain('Redes');
    expect([...host.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Equipo',
      'Otros',
    ]);
  });

  it('«agregar» abre lo que dé el que usa la hoja y deja lo creado en la lista y elegido', async () => {
    const run = vi.fn(async () => ({ id: 'nuevo', title: 'Recién creada' }));
    const { host, close } = mount({ create: { label: 'Nueva persona', run } });
    await wait();
    footer(host, 'Nueva persona')?.click();
    await wait();
    expect(run).toHaveBeenCalledOnce();
    // Única al tocar: queda elegida y la hoja cierra con ella.
    expect(close).toHaveBeenCalledWith(['nuevo']);
    expect(host.textContent).toContain('Recién creada');
  });

  it('si «agregar» se cancela, nada cambia', async () => {
    const run = vi.fn(async () => undefined);
    const { host, close } = mount({ create: { label: 'Nueva', run } });
    await wait();
    footer(host, 'Nueva')?.click();
    await wait();
    expect(close).not.toHaveBeenCalled();
    expect(buttons(host)).toHaveLength(3);
  });
});

describe('SelectSheet: opciones por fila', () => {
  const named = (host: HTMLElement, text: string) =>
    [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.trim().startsWith(text),
    );

  it('sin `manage` no hay menú de opciones', async () => {
    const { host } = mount();
    await wait();
    expect(host.querySelector('[aria-label^="Opciones de"]')).toBeNull();
  });

  it('cada fila tiene un solo botón de opciones: «Editar» cambia el elemento y «Eliminar» lo quita (y de lo elegido)', async () => {
    const edit = vi.fn(async (id: string) => ({ id, title: 'Renombrada' }));
    const remove = vi.fn(async () => true);
    const { host, close } = mount({
      selection: 'multiple',
      selected: ['p1'],
      manage: { edit, remove },
    });
    await wait();
    expect(host.querySelectorAll('[aria-label^="Opciones de"]')).toHaveLength(
      3,
    );
    openMenus(host);
    named(host, 'Editar')?.click();
    await wait();
    expect(edit).toHaveBeenCalledWith('p0');
    expect(host.textContent).toContain('Renombrada');
    expect(host.textContent).not.toContain('Persona 0');
    openMenus(host);
    // La fila de «Persona 1» (la elegida) es la segunda.
    [...host.querySelectorAll<HTMLButtonElement>('button')]
      .filter((b) => b.textContent?.trim().startsWith('Eliminar'))[1]
      ?.click();
    await wait();
    expect(remove).toHaveBeenCalledWith('p1');
    expect(host.textContent).not.toContain('Persona 1');
    named(host, 'Aplicar')?.click();
    expect(close).toHaveBeenCalledWith([]);
  });

  it('si borrar no se confirma, la fila se queda', async () => {
    const { host } = mount({ manage: { remove: async () => false } });
    await wait();
    openMenus(host);
    named(host, 'Eliminar')?.click();
    await wait();
    expect(host.textContent).toContain('Persona 0');
  });
});
