import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Button, EmptyState, Sheet, Tabs } from '@enrique/ui';
import CheckCheckIcon from 'lucide-solid/icons/check-check';
import { For, Show } from 'solid-js';
import NotificationItem from '../NotificationItem/NotificationItem';
import { useNotificationsSheet } from './NotificationsSheet.hooks';
import styles from './NotificationsSheet.module.css';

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
          ]}
          active={sheet.view()}
          onSelect={sheet.setView}
        />
        <Show
          when={sheet.threads().length > 0}
          fallback={
            <EmptyState
              compact
              title={
                sheet.view() === 'unread'
                  ? 'Nada sin leer.'
                  : 'No hay hilos sin resolver.'
              }
            />
          }
        >
          <ul class={styles.list}>
            <For each={sheet.threads()}>
              {(thread) => (
                <li>
                  <NotificationItem
                    thread={thread}
                    onOpen={() => sheet.open(thread)}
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
