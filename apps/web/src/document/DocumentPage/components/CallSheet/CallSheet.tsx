import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Sheet } from '@enrique/ui';
import { Show } from 'solid-js';
import { useCallSheet } from './CallSheet.hooks';
import styles from './CallSheet.module.css';

type Props = SheetLayerProps & {
  documentId: string;
};

/** Hoja con la llamada de video del documento (Jitsi en un iframe). */
export default function CallSheet(props: Props) {
  const sheet = useCallSheet({ documentId: () => props.documentId });

  return (
    <Sheet
      open={props.open}
      subtitle="Documento"
      title="Llamada"
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <Show
        when={!sheet.room.error}
        fallback={<p class={styles.note}>No pude abrir la llamada.</p>}
      >
        <Show
          when={sheet.url()}
          fallback={<p class={styles.note}>Cargando…</p>}
        >
          {(url) => (
            <iframe
              class={styles.frame}
              title="Llamada de video"
              src={url()}
              allow="camera; microphone; display-capture; autoplay; fullscreen"
            />
          )}
        </Show>
      </Show>
    </Sheet>
  );
}
