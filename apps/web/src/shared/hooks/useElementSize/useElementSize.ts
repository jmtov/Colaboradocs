import { createSignal, onCleanup } from 'solid-js';

export type ElementSize = { width: number; height: number };

const EMPTY: ElementSize = { width: 0, height: 0 };

/**
 * Mide un elemento y lo mantiene al día (`ResizeObserver`). Se usa como `ref`:
 * `const bar = useElementSize(); <div ref={bar.ref}>` y `bar.size().height`.
 * Mide la caja de borde (padding incluido). Vale `0 × 0` mientras no hay elemento; al soltarlo vuelve a 0.
 * Autocontenido: no depende de nada del proyecto.
 */
export function useElementSize() {
  const [size, setSize] = createSignal<ElementSize>(EMPTY);
  let observer: ResizeObserver | undefined;

  const stop = () => {
    observer?.disconnect();
    observer = undefined;
  };

  const ref = (element: HTMLElement | undefined) => {
    stop();
    if (!element) {
      setSize(EMPTY);
      return;
    }
    const read = () => {
      const rect = element.getBoundingClientRect();
      setSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    observer = new ResizeObserver(read);
    observer.observe(element);
  };

  onCleanup(stop);
  return { ref, size };
}
