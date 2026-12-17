import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Sheet } from '@enrique/ui';
import { For, Show } from 'solid-js';
import { NAV_TITLES } from '@/document/DocumentPage/components/ReviewNavigation/ReviewNavigation.constants';
import type {
  NavItem,
  NavKind,
} from '@/document/DocumentPage/components/ReviewNavigation/ReviewNavigation.types';
import FeedItem from '@/shared/ui/FeedItem/FeedItem';
import type { FeedEntry } from '@/shared/ui/FeedItem/FeedItem.types';
import styles from './BlockListSheet.module.css';

type Props = SheetLayerProps<string> & {
  kind: NavKind;
  items: NavItem[];
};

/**
 * Con comentarios se ve como una notificación; el documento ya es este, así que abajo va la
 * sección. «2 hilos» solo se dice cuando hay más de uno.
 */
function toEntry(item: NavItem): FeedEntry {
  const comment = item.comment;
  if (!comment) {
    const context = [item.section, item.meta].filter(Boolean).join(' · ');
    return { text: item.text, context };
  }
  const several = !item.meta.startsWith('1 ');
  return {
    ...comment,
    action: 'comentó',
    quote: item.text,
    context: [item.section, several ? item.meta : '']
      .filter(Boolean)
      .join(' · '),
  };
}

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
              <FeedItem
                entry={toEntry(item)}
                onOpen={() => props.close(item.id)}
              />
            )}
          </For>
        </nav>
      </Show>
    </Sheet>
  );
}
