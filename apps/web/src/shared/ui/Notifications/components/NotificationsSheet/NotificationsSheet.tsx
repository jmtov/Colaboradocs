import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Button, EmptyState, Sheet, Tabs } from '@enrique/ui';
import BellOffIcon from 'lucide-solid/icons/bell-off';
import CheckCheckIcon from 'lucide-solid/icons/check-check';
import CircleCheckIcon from 'lucide-solid/icons/circle-check';
import { For, Show } from 'solid-js';
import NotificationItem from '../NotificationItem/NotificationItem';
import { useNotificationsSheet } from './NotificationsSheet.hooks';
import styles from './NotificationsSheet.module.css';

const EMPTY = {
  unread: { icon: CheckCheckIcon, title: 'Nada sin leer.' },
  open: { icon: CircleCheckIcon, title: 'No hay hilos sin resolver.' },
  all: { icon: BellOffIcon, title: 'Todavía no hay avisos.' },
};

export default function NotificationsSheet(props: SheetLayerProps) {
  const sheet = useNotificationsSheet({ close: () => props.close() });

  return (
    <Sheet
      open={props.open}
      title="Notificaciones"
      // Alto fijo: la hoja no salta al cambiar de pestaña.
      fullScreen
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
          fallback={
            <EmptyState
              compact
              icon={EMPTY[sheet.view()].icon}
              title={EMPTY[sheet.view()].title}
            />
          }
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
