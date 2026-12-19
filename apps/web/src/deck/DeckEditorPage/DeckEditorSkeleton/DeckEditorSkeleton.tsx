import { Skeleton } from '@enrique/ui';
import styles from './DeckEditorSkeleton.module.css';

/** El editor de presentaciones mientras abre: la barra y el lienzo. */
export default function DeckEditorSkeleton() {
  return (
    <div class={styles.app} role="status" aria-label="Abriendo el editor">
      <header class={styles.toolbar}>
        <Skeleton width="12rem" height="2rem" />
        <Skeleton width="8rem" height="1.5rem" />
        <span class={styles.spacer} />
        <Skeleton width="6rem" height="2rem" />
        <Skeleton width="6rem" height="2rem" />
        <Skeleton width="7rem" height="2rem" />
      </header>
      <main class={styles.preview}>
        <div class={styles.slide} />
      </main>
    </div>
  );
}
