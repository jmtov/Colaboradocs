/**
 * Menús de `@enrique/ui` en pruebas: las opciones se montan al tocar el botón, de a un menú, y
 * happy-dom no abre popovers.
 */
HTMLElement.prototype.showPopover ??= () => undefined;
HTMLElement.prototype.hidePopover ??= () => undefined;

/** Toca el botón de un menú y devuelve el panel que abrió (cierra antes el que hubiera). */
export function openMenu(trigger: HTMLElement): HTMLElement {
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  const before = new Set(document.querySelectorAll('[data-part="menu"]'));
  trigger.click();
  const panel = [
    ...document.querySelectorAll<HTMLElement>('[data-part="menu"]'),
  ].find((menu) => !before.has(menu));
  if (!panel) throw new Error('el botón no abrió un menú');
  return panel;
}

export const menuTriggers = (root: ParentNode = document): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>('button[aria-haspopup="menu"]'),
];

export const menuItems = (panel: ParentNode): HTMLButtonElement[] => [
  ...panel.querySelectorAll<HTMLButtonElement>('[data-part="menu-item"]'),
];

export const itemLabel = (item: Element): string =>
  item.querySelector('[data-part="menu-item-label"]')?.textContent ?? '';

/**
 * Abre los menús de `root`, uno por uno, hasta la opción número `index` llamada `label`: la deja
 * abierta y la devuelve.
 */
export function menuItem(
  label: string,
  root: ParentNode = document,
  index = 0,
): HTMLButtonElement | undefined {
  let skip = index;
  for (const trigger of menuTriggers(root)) {
    const panel = openMenu(trigger);
    for (const item of menuItems(panel)) {
      if (itemLabel(item) === label && skip-- === 0) return item;
    }
  }
}
