import { For, Show } from 'solid-js';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import Skeleton from '@/shared/ui/Skeleton/Skeleton';
import SkeletonLines from '@/shared/ui/Skeleton/SkeletonLines';
import styles from './ListPlaceholder.module.css';

const CARDS = [0, 1, 2, 3, 4, 5];

type Props = {
  /** La lista no pudo cargarse; si no, todavía está llegando. */
  failed: boolean;
  /** Lo que se carga, con su artículo: «los documentos», «las etiquetas». */
  subject: string;
  onRetry: () => void;
};

/**
 * El lugar de una lista de la home que aún no está: tarjetas vacías mientras llega, o el motivo si
 * falló. Solo ocupa el contenido del tab: el título y los tabs siguen donde están.
 */
export default function ListPlaceholder(props: Props) {
  return (
    <Show
      when={props.failed}
      fallback={
        <ul class={styles.grid} role="status" aria-label="Cargando">
          <For each={CARDS}>
            {() => (
              <li class={styles.card}>
                <Skeleton width="40%" height="0.75rem" />
                <Skeleton width="80%" height="1.5rem" />
                <SkeletonLines lines={2} />
              </li>
            )}
          </For>
        </ul>
      }
    >
      <LoadFailure subject={props.subject} onRetry={props.onRetry} />
    </Show>
  );
}
