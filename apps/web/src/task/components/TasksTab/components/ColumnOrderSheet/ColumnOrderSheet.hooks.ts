import { createSignal } from 'solid-js';
import type { ColumnOrderSheetProps } from './ColumnOrderSheet';

/** El orden que se va armando y cómo terminarlo. */
export function useColumnOrderSheet(props: ColumnOrderSheetProps) {
  const [order, setOrder] = createSignal(props.order);

  return {
    order,
    /** Mueve el grupo de `index` un lugar (`-1` sube, `1` baja). */
    move: (index: number, step: -1 | 1) => {
      const next = [...order()];
      const target = index + step;
      const [moved] = next.splice(index, 1);
      if (moved === undefined || target < 0 || target > next.length) return;
      next.splice(target, 0, moved);
      setOrder(next);
    },
    apply: () => props.close(order()),
  };
}
