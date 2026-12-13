const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** El texto de un elemento sin lo decorativo (`aria-hidden`: las iniciales de una imagen de persona). */
export function visibleText(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll(
    '[aria-hidden="true"], [role="img"]',
  ))
    hidden.remove();
  return copy.textContent?.trim() ?? '';
}

/** El rótulo de una fila que abre una hoja: la de la app lo lleva en su `<label>`; la de la lib, dentro. */
const rowName = (button: Element): string =>
  (
    button.closest('label') ??
    button.querySelector('[data-part="field-row-label"]')
  )?.textContent?.trim() ?? '';

/** La hoja abierta más arriba. */
const topSheet = () => [...document.querySelectorAll('dialog[open]')].at(-1);

/**
 * En una prueba: abre la fila de una hoja de formulario (por su rótulo) y elige una opción de la hoja
 * de opciones que se abre (por el principio de su texto).
 */
export async function pickOption(
  row: string,
  option: string,
  /** Dónde está la fila; por omisión, la hoja abierta más arriba (un formulario que no está en una hoja pasa su contenedor). */
  root: ParentNode | undefined = topSheet(),
): Promise<void> {
  const rowButton = [
    ...(root?.querySelectorAll<HTMLButtonElement>(
      'button[aria-haspopup="dialog"]',
    ) ?? []),
  ].find((button) => rowName(button).startsWith(row));
  if (!rowButton) throw new Error(`no hay una fila «${row}»`);
  rowButton.click();
  await wait(80);
  const choice = [
    ...(topSheet()?.querySelectorAll<HTMLButtonElement>(
      'ul button, [data-part="select-list"] button',
    ) ?? []),
  ].find((button) => visibleText(button).startsWith(option));
  if (!choice) throw new Error(`no hay una opción «${option}» en «${row}»`);
  choice.click();
  await wait(80);
}

/** ¿La hoja de arriba tiene una fila con ese rótulo? */
export function hasRow(row: string): boolean {
  return [
    ...(topSheet()?.querySelectorAll<HTMLButtonElement>(
      'button[aria-haspopup="dialog"]',
    ) ?? []),
  ].some((button) => rowName(button).startsWith(row));
}
