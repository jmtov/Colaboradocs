import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Sheet } from '@enrique/ui';
import ArrowRightIcon from 'lucide-solid/icons/arrow-right';
import { For, Show } from 'solid-js';
import { NAV_TITLES } from '@/document/DocumentPage/components/ReviewNavigation/ReviewNavigation.constants';
import type {
  NavItem,
  NavKind,
} from '@/document/DocumentPage/components/ReviewNavigation/ReviewNavigation.types';
import styles from './BlockListSheet.module.css';

type Props = SheetLayerProps<string> & {
  kind: NavKind;
  items: NavItem[];
};

/** Hoja con los bloques de un recorrido; elegir uno la cierra con el id del bloque. */
export default function BlockListSheet(props: Props) {
  return (
    <Sheet
      open={props.open}
      subtitle="Revisión"
      title={NAV_TITLES[props.kind]}
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <Show
        when={props.items.length > 0}
        fallback={<p class={styles.empty}>No hay bloques en esta lista.</p>}
      >
        <nav class={styles.list} aria-label="Bloques">
          <For each={props.items}>
            {(item) => (
              <button
                type="button"
                class={styles.item}
                data-flat
                onClick={() => props.close(item.id)}
              >
                <span class={styles.body}>
                  <span class={styles.section}>
                    {item.section}
                    <Show when={item.meta}> · {item.meta}</Show>
                  </span>
                  <span class={styles.text}>{item.text}</span>
                </span>
                <ArrowRightIcon class={styles.icon} />
              </button>
            )}
          </For>
        </nav>
      </Show>
    </Sheet>
  );
}
