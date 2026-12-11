import { Button } from '@colaboradocs/review-ui';
import type { Component } from 'solid-js';
import { Show } from 'solid-js';
import styles from './StateCard.module.css';

type Props = {
  icon: Component<{ class?: string }>;
  title: string;
  description?: string;
  /** El botón de salida («Reintentar»); sin él, la tarjeta solo informa. */
  action?: {
    label: string;
    icon: Component<{ class?: string }>;
    onClick: () => void;
  };
};

/** Una lista que no tiene qué mostrar y dice por qué: ícono, título, descripción y, si hay salida, un botón. */
export default function StateCard(props: Props) {
  return (
    <div class={styles.card} role="status">
      <props.icon class={styles.icon} />
      <h2 class={styles.title}>{props.title}</h2>
      <Show when={props.description}>
        <p class={styles.description}>{props.description}</p>
      </Show>
      <Show when={props.action}>
        {(action) => (
          <Button
            class={styles.action}
            icon={action().icon}
            onClick={action().onClick}
          >
            {action().label}
          </Button>
        )}
      </Show>
    </div>
  );
}
