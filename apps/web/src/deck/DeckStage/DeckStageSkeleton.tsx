import { Skeleton } from '@enrique/ui';
import { Show } from 'solid-js';
import ActionIsland from '@/shared/ui/ActionIsland/ActionIsland';
import SafeArea from '@/shared/ui/SafeArea/SafeArea';
import styles from './DeckStageSkeleton.module.css';

/**
 * El editor o el visor de presentaciones mientras abren: el lienzo a sangre y, encima, las islas de arriba y
 * (el editor) la barra de abajo, como el `DeckStage` real.
 */
export default function DeckStageSkeleton(props: {
  /** Qué se está abriendo (lo lee el lector de pantalla). */
  label: string;
  /** Con la barra de abajo (el editor). */
  dock?: boolean;
}) {
  return (
    <div
      class={styles.app}
      classList={{ [styles.noDock ?? '']: !props.dock }}
      role="status"
      aria-label={props.label}
    >
      <main class={styles.preview}>
        <div class={styles.slide} />
      </main>
      <div class={styles.top}>
        <div class={styles.inner}>
          <ActionIsland>
            <Skeleton width="2rem" height="2rem" />
          </ActionIsland>
          <div class={styles.title}>
            <Skeleton width="10rem" height="1rem" />
          </div>
          <ActionIsland>
            <Skeleton width="2rem" height="2rem" />
            <Skeleton width="6rem" height="2rem" />
          </ActionIsland>
        </div>
      </div>
      <Show when={props.dock}>
        <SafeArea edges={['bottom']} class={styles.dock}>
          <ActionIsland>
            <Skeleton width="2rem" height="2rem" />
            <Skeleton width="2rem" height="2rem" />
            <Skeleton width="5.5rem" height="2rem" />
            <Skeleton width="5.5rem" height="2rem" />
          </ActionIsland>
        </SafeArea>
      </Show>
    </div>
  );
}
