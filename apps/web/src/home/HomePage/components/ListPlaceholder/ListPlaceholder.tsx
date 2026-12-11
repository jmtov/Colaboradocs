import { Button } from '@colaboradocs/review-ui';
import RefreshIcon from 'lucide-solid/icons/rotate-cw';
import { createEffect, For, on, Show } from 'solid-js';
import { useOnline } from '@/shared/offline/online';
import Skeleton from '@/shared/ui/Skeleton/Skeleton';
import SkeletonLines from '@/shared/ui/Skeleton/SkeletonLines';
import styles from './ListPlaceholder.module.css';

const CARDS = [0, 1, 2, 3, 4, 5];

type Props = {
  /** La lista no pudo cargarse; si no, todavía está llegando. */
  failed: boolean;
  onRetry: () => void;
};

/**
 * El lugar de una lista de la home que aún no está: tarjetas vacías mientras llega, o el motivo si
 * falló. Solo ocupa el contenido del tab: el título y los tabs siguen donde están. Al volver la red
 * vuelve a pedir la lista sola.
 */
export default function ListPlaceholder(props: Props) {
  const online = useOnline();
  createEffect(
    on(
      online,
      (now) => {
        if (now && props.failed) props.onRetry();
      },
      { defer: true },
    ),
  );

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
      <div class={styles.failed} role="status">
        <p class={styles.message}>
          {online()
            ? 'No se pudo cargar la lista.'
            : 'Sin conexión. La lista aparece cuando vuelva la red.'}
        </p>
        <Button icon={RefreshIcon} onClick={props.onRetry}>
          Reintentar
        </Button>
      </div>
    </Show>
  );
}
