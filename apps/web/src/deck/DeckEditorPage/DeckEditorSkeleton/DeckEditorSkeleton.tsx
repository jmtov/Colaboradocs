import { Skeleton } from '@enrique/ui';
import ActionIsland from '@/shared/ui/ActionIsland/ActionIsland';
import SafeArea from '@/shared/ui/SafeArea/SafeArea';
import styles from './DeckEditorSkeleton.module.css';

/** El editor de presentaciones mientras abre: el lienzo a sangre y, encima, las islas de arriba y la barra de abajo, como el editor real. */
export default function DeckEditorSkeleton() {
  return (
    <div class={styles.app} role="status" aria-label="Abriendo el editor">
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
      <SafeArea edges={['bottom']} class={styles.dock}>
        <ActionIsland>
          <Skeleton width="2rem" height="2rem" />
          <Skeleton width="2rem" height="2rem" />
          <Skeleton width="5.5rem" height="2rem" />
          <Skeleton width="5.5rem" height="2rem" />
        </ActionIsland>
      </SafeArea>
    </div>
  );
}
