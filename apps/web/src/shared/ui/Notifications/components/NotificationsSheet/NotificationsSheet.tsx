import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Button, EmptyState, Sheet, Tabs } from '@enrique/ui';
import CheckCheckIcon from 'lucide-solid/icons/check-check';
import { For, Show } from 'solid-js';
import NotificationItem from '../NotificationItem/NotificationItem';
import { useNotificationsSheet } from './NotificationsSheet.hooks';
import styles from './NotificationsSheet.module.css';

const EMPTY = {
  unread: 'Nada sin leer.',
  open: 'No hay hilos sin resolver.',
  all: 'Todavía no hay avisos.',
};

export default function NotificationsSheet(props: SheetLayerProps) {
  const sheet = useNotificationsSheet({ close: () => props.close() });

  return (
    <Sheet
      open={props.open}
      title="Notificaciones"
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <Tabs
          label="Qué hilos ver"
          tabs={[
            { key: 'unread', name: 'Sin leer' },
            { key: 'open', name: 'Sin resolver' },
            { key: 'all', name: 'Todo' },
          ]}
          active={sheet.view()}
          onSelect={sheet.setView}
        />
        <Show
          when={sheet.notices().length > 0}
          fallback={<EmptyState compact title={EMPTY[sheet.view()]} />}
        >
          <ul class={styles.list}>
            <For each={sheet.notices()}>
              {(notice) => (
                <li>
                  <NotificationItem
                    notice={notice}
                    onOpen={() => sheet.open(notice)}
                  />
                </li>
              )}
            </For>
          </ul>
        </Show>
        <Show when={sheet.hasUnread()}>
          <Button icon={CheckCheckIcon} onClick={sheet.markAll}>
            Marcar todo como leído
          </Button>
        </Show>
      </div>
    </Sheet>
  );
}
