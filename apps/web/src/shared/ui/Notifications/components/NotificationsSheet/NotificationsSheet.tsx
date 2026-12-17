import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Button, EmptyState, Row, Sheet, Tabs } from '@enrique/ui';
import CheckCheckIcon from 'lucide-solid/icons/check-check';
import { For, Show } from 'solid-js';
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
          <For each={sheet.threads()}>
            {(thread) => (
              <Row
                title={thread.documentTitle}
                description={
                  <span class={styles.description}>
                    <span class={styles.muted}>«{thread.blockExcerpt}»</span>
                    <span>
                      <strong>{thread.lastAuthor}:</strong> {thread.lastText}
                    </span>
                    <span class={styles.muted}>
                      {sheet.when(thread.lastAt)}
                    </span>
                  </span>
                }
                trailing={
                  <Show when={thread.unread > 0}>
                    <span class={styles.count}>{thread.unread}</span>
                  </Show>
                }
                onClick={() => sheet.open(thread)}
              />
            )}
          </For>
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
