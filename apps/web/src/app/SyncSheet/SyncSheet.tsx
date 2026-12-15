import {
  BottomSheet,
  Button,
  formatRelativeTime,
  type SheetLayerProps,
  type SyncEntry,
} from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CopyIcon from 'lucide-solid/icons/copy';
import RefreshIcon from 'lucide-solid/icons/refresh-cw';
import TrashIcon from 'lucide-solid/icons/trash';
import { For, type JSX, Show } from 'solid-js';
import SectionTitle from '@/shared/ui/SectionTitle/SectionTitle';
import { useSyncSheet } from './SyncSheet.hooks';
import styles from './SyncSheet.module.css';
import { describeEntry, describeServerTask } from './SyncSheet.utils';

/**
 * Lo que se hizo sin conexión y todavía no está en el servidor. Lo que no se pudo enviar (otra persona
 * cambió la tarea, ya no hay permiso, el documento cambió) se ve primero, con el motivo y lo que escribió
 * la persona, para decidir qué hacer con cada cosa.
 */
export default function SyncSheet(props: SheetLayerProps) {
  const sync = useSyncSheet(() => props.close());

  function item(entry: SyncEntry, stuck: boolean): JSX.Element {
    const description = describeEntry(entry);
    const server = describeServerTask(entry.detail);
    const now = Date.now();
    const mine = formatRelativeTime(
      new Date(entry.createdAt).toISOString(),
      now,
    );
    const title = server?.title ?? description.subject;
    const reason =
      entry.status === 'conflict' && server?.by
        ? `${server.by} cambió la tarea mientras no tenías conexión.`
        : entry.reason;
    return (
      <li class={styles.item} data-stuck={stuck ? '' : undefined}>
        <p class={styles.kind}>{description.kind}</p>
        <Show when={title}>
          {(value) => <p class={styles.title}>{value()}</p>}
        </Show>
        <Show when={reason}>
          {(value) => <p class={styles.reason}>{value()}</p>}
        </Show>
        <div class={styles.block}>
          <p class={styles.blockLabel}>Tu cambio · {mine}</p>
          <For each={description.lines}>
            {(line) => <p class={styles.line}>{line}</p>}
          </For>
          <Show when={description.text}>
            {(text) => <p class={styles.text}>{text()}</p>}
          </Show>
        </div>
        <Show when={server}>
          {(value) => (
            <div class={styles.block} data-server>
              <p class={styles.blockLabel}>
                {value().by ?? 'En el servidor ahora'}
                <Show when={value().at}>
                  {(at) => <> · {formatRelativeTime(at(), now)}</>}
                </Show>
              </p>
              <For each={value().lines}>
                {(line) => <p class={styles.line}>{line}</p>}
              </For>
            </div>
          )}
        </Show>
        <Show when={!stuck}>
          <p class={styles.hint}>Se envía al volver la conexión.</p>
        </Show>
        <div class={styles.actions}>
          <Show when={entry.status === 'conflict'}>
            <Button
              icon={CheckIcon}
              size="sm"
              onClick={() => sync.keepMine(entry.id)}
            >
              Quedarme con el mío
            </Button>
          </Show>
          <Show when={entry.status === 'rejected'}>
            <Button
              icon={RefreshIcon}
              size="sm"
              onClick={() => sync.retry(entry.id)}
            >
              Reintentar
            </Button>
          </Show>
          <Show when={stuck ? description.text : null}>
            {(text) => (
              <Button
                icon={CopyIcon}
                size="sm"
                onClick={() => void sync.copyText(text())}
              >
                Copiar el texto
              </Button>
            )}
          </Show>
          <Button
            icon={TrashIcon}
            size="sm"
            onClick={() => void sync.discard(entry.id, stuck)}
          >
            Descartar
          </Button>
        </div>
        <Show when={entry.status === 'conflict'}>
          <p class={styles.hint}>
            «Quedarme con el mío» reemplaza lo del servidor. «Descartar» borra
            tu cambio.
          </p>
        </Show>
      </li>
    );
  }

  return (
    <BottomSheet
      open={props.open}
      kicker="Sincronización"
      title="Cambios pendientes"
      compact
      onClose={props.onClose}
    >
      <Show when={sync.stuck().length > 0}>
        <SectionTitle as="h3">Necesitan tu decisión</SectionTitle>
        <ul class={styles.list}>
          <For each={sync.stuck()}>{(entry) => item(entry, true)}</For>
        </ul>
      </Show>
      <Show when={sync.waiting().length > 0}>
        <SectionTitle as="h3">Esperando conexión</SectionTitle>
        <ul class={styles.list}>
          <For each={sync.waiting()}>{(entry) => item(entry, false)}</For>
        </ul>
      </Show>
    </BottomSheet>
  );
}
