import styles from './Prose.module.css';

/** Margen de píxeles para tolerar los decimales del scroll. */
const EDGE_TOLERANCE = 1;

/**
 * Envuelve un elemento que se desliza en horizontal (`overflow-x: auto`) y le
 * añade una sombra en el borde que tiene más contenido por ver. La sombra es
 * una capa aparte, apilada en la misma celda de una cuadrícula, que no recibe
 * toques; el marco marca con `data-more-start` / `data-more-end` qué bordes
 * mostrar.
 */
export function wrapScrollable(scroller: HTMLElement): HTMLElement {
  const frame = document.createElement('div');
  frame.className = styles.scrollFrame ?? '';
  frame.dataset.scrollFrame = '';
  const shadow = document.createElement('div');
  shadow.className = styles.scrollShadow ?? '';
  frame.append(scroller, shadow);

  const update = () => {
    const { scrollLeft, clientWidth, scrollWidth } = scroller;
    frame.toggleAttribute('data-more-start', scrollLeft > EDGE_TOLERANCE);
    frame.toggleAttribute(
      'data-more-end',
      scrollLeft + clientWidth < scrollWidth - EDGE_TOLERANCE,
    );
  };

  scroller.addEventListener('scroll', update, { passive: true });
  // Al montarse y al cambiar de tamaño (rotar, cargar la fuente) se vuelve a medir.
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    if (scroller.firstElementChild)
      observer.observe(scroller.firstElementChild);
  }
  return frame;
}
