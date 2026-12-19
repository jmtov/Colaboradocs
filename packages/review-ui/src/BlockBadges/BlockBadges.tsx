import { Button } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import CommentIcon from 'lucide-solid/icons/message-circle';
import { Show } from 'solid-js';
import styles from './BlockBadges.module.css';

type Props = {
  /** Cuántas personas dieron OK. */
  approvals: number;
  /** El revisor actual ya dio OK: se dice a los lectores de pantalla, sin cambiar el aspecto. */
  mine: boolean;
  /** Hilos sin resolver. */
  openThreads: number;
  onOpenApprovals: () => void;
  onOpenComments: () => void;
};

/** Las dos insignias de un bloque, cada una un botón: los OK y los hilos abiertos. */
export default function BlockBadges(props: Props) {
  return (
    <>
      <Show when={props.approvals > 0}>
        <Button
          icon={CheckIcon}
          tone="accent"
          size="xs"
          class={styles.pill}
          aria-label={`${props.approvals} OK${props.mine ? ' (incluido el tuyo)' : ''}: ver quién`}
          onClick={props.onOpenApprovals}
        >
          {props.approvals}
        </Button>
      </Show>
      <Show when={props.openThreads > 0}>
        <Button
          icon={CommentIcon}
          tone="accent"
          size="xs"
          class={styles.pill}
          aria-label={`${props.openThreads} ${props.openThreads === 1 ? 'hilo abierto' : 'hilos abiertos'}: ver comentarios`}
          onClick={props.onOpenComments}
        >
          {props.openThreads} {props.openThreads === 1 ? 'hilo' : 'hilos'}
        </Button>
      </Show>
    </>
  );
}
