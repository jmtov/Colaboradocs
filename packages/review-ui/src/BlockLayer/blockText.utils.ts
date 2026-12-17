/** Marca lo que la revisión monta dentro de un bloque (pastillas de OK e hilos): no es su texto. */
export const BLOCK_ADDON_ATTRIBUTE = 'data-block-addon';

const textOf = (element: Element): string => {
  const clean = element.cloneNode(true) as Element;
  for (const addon of clean.querySelectorAll(`[${BLOCK_ADDON_ATTRIBUTE}]`)) {
    addon.remove();
  }
  return clean.textContent ?? '';
};

/** El texto de un bloque; el de una fila, con sus celdas separadas. */
export function blockTextOf(block: HTMLElement | null): string {
  if (!block) return '';
  if (block.tagName !== 'TR') return textOf(block);
  return Array.from(block.children)
    .map((cell) => textOf(cell).trim())
    .join(' · ');
}
