import type { DeckEngineOptions, PreviewChange } from './engine.types';

type Handlers = Pick<
  DeckEngineOptions,
  'onBlock' | 'onAdd' | 'onDelete' | 'onHover'
>;

const TITLE_SIZES = ['xl', 'lg', 'md', 'sm'] as const;

/** El índice de bloque de la celda que contiene `target`, o `null`. */
function blockOf(target: EventTarget | null): number | null {
  const el =
    target instanceof Element ? target.closest('.cell[data-block]') : null;
  return el ? Number(el.getAttribute('data-block')) : null;
}

/**
 * Lo que solo existe en la vista previa del editor: pulsar una celda (o su «+» o su «eliminar») avisa al
 * editor, pasar el puntero la resalta allá, y el editor puede resaltar un bloque, dibujar las celdas o
 * probar variantes de la slide actual. Los eventos se delegan en la raíz.
 */
export function createPreviewBridge(
  root: HTMLElement,
  current: () => HTMLElement | undefined,
  handlers: Handlers,
) {
  root.setAttribute('data-preview', '');
  let hovered: number | null = null;

  const onClick = (ev: MouseEvent) => {
    const target = ev.target instanceof Element ? ev.target : null;
    const del = target?.closest('.cell-delete');
    if (del) {
      const owner = blockOf(del);
      if (owner !== null) handlers.onDelete?.(owner);
      return;
    }
    const add = target?.closest('.add-cell');
    if (add) {
      handlers.onAdd?.({
        col: Number(add.getAttribute('data-add-col')),
        row: Number(add.getAttribute('data-add-row')),
      });
      return;
    }
    const index = blockOf(ev.target);
    if (index !== null) handlers.onBlock?.(index);
  };
  const onOver = (ev: MouseEvent) => {
    const index = blockOf(ev.target);
    if (index === hovered) return;
    hovered = index;
    handlers.onHover?.(index);
  };
  root.addEventListener('click', onClick, true);
  root.addEventListener('mouseover', onOver);

  function highlight(blockIndex: number | null) {
    const slide = current();
    if (!slide) return;
    for (const lit of slide.querySelectorAll('.cell.hl'))
      lit.classList.remove('hl');
    if (blockIndex === null) return;
    slide
      .querySelector(`.cell[data-block="${Number(blockIndex)}"]`)
      ?.classList.add('hl');
  }

  function setCells(on: boolean) {
    root.classList.toggle('show-cells', on);
  }

  // Lo que la slide era antes de probar variantes, para poder deshacerlo.
  let original:
    | {
        slide: HTMLElement;
        cls: string;
        style: string | null;
        titleCls: string | null;
      }
    | undefined;

  function setPreview(v: PreviewChange) {
    const s = current();
    if (!s) return;
    const title = s.querySelector<HTMLElement>('.title');
    if (!original || original.slide !== s)
      original = {
        slide: s,
        cls: s.className,
        style: s.getAttribute('style'),
        titleCls: title ? title.className : null,
      };
    if (v.reset) {
      s.className = original.cls;
      if (original.style === null) s.removeAttribute('style');
      else s.setAttribute('style', original.style);
      if (title && original.titleCls) title.className = original.titleCls;
      return;
    }
    if ('tone' in v) {
      s.classList.remove('tone-accent', 'tone-inverse');
      if (v.tone && v.tone !== 'default') s.classList.add(`tone-${v.tone}`);
    }
    if ('density' in v) {
      s.classList.toggle('compact', v.density === 'compact');
      s.classList.toggle('spacious', v.density === 'spacious');
    }
    if ('titleSize' in v && title && v.titleSize) {
      for (const z of TITLE_SIZES) title.classList.remove(`t-${z}`);
      title.classList.add(`t-${v.titleSize}`);
    }
    if ('category' in v) {
      if (v.category === null || v.category === undefined) {
        s.style.removeProperty('--c');
        s.classList.remove('has-category');
      } else {
        s.style.setProperty('--c', `var(--cat-${Number(v.category) + 1})`);
        s.classList.add('has-category');
      }
    }
  }

  return {
    highlight,
    setCells,
    setPreview,
    destroy() {
      root.removeEventListener('click', onClick, true);
      root.removeEventListener('mouseover', onOver);
      root.classList.remove('show-cells');
    },
  };
}
