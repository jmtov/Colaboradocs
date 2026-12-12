import {
  BottomSheet,
  Button,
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
import { describeCurrent, describeEntry } from './SyncSheet.utils';

/**
 * Lo que se hizo sin conexión y todavía no está en el servidor. Lo que no se pudo enviar (otra persona
 * cambió la tarea, ya no hay permiso, el documento cambió) se ve primero, con el motivo y lo que escribió
 * la persona, para decidir qué hacer con cada cosa.
 */
export default function SyncSheet(props: SheetLayerProps) {
  const sync = useSyncSheet(() => props.close());

  function item(entry: SyncEntry, stuck: boolean): JSX.Element {
    const description = describeEntry(entry);
    const current = describeCurrent(entry.detail);
    return (
      <li class={styles.item} data-stuck={stuck ? '' : undefined}>
        <p class={styles.what}>{description.what}</p>
        <Show when={description.subject}>
          {(subject) => <p class={styles.subject}>{subject()}</p>}
        </Show>
        <Show when={description.text}>
          {(text) => <p class={styles.text}>{text()}</p>}
        </Show>
        <Show when={entry.reason}>
          {(reason) => <p class={styles.reason}>{reason()}</p>}
        </Show>
        <Show when={current}>
          {(value) => <p class={styles.current}>Ahora: {value()}</p>}
        </Show>
        <Show when={!stuck}>
          <p class={styles.subject}>Se envía al volver la conexión.</p>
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
            onClick={() => sync.discard(entry.id)}
          >
            Descartar
          </Button>
        </div>
      </li>
    );
  }

  return (
    <BottomSheet
      open={props.open}
      kicker="Sin conexión"
      title="Cambios sin enviar"
      compact
      onClose={props.onClose}
    >
      <Show when={sync.stuck().length > 0}>
        <SectionTitle as="h3">No se pudo sincronizar</SectionTitle>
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
