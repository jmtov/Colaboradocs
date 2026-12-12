import { Button } from '@colaboradocs/review-ui';
import type { Component } from 'solid-js';
import { Show } from 'solid-js';
import styles from './StateCard.module.css';

type Props = {
  icon: Component<{ class?: string }>;
  title: string;
  description?: string;
  /**
   * El botón de salida («Reintentar», «Quitar el filtro»); sin él, la tarjeta solo informa. Con
   * `href` es un enlace: un clic normal llama a `onClick`, para navegar sin recargar.
   */
  action?: {
    label: string;
    icon: Component<{ class?: string }>;
    onClick?: () => void;
    href?: string;
  };
  /** Más baja, con el ícono junto al título: para un filtro sin resultados o un hueco dentro de un panel. */
  compact?: boolean;
};

/** Una lista que no tiene qué mostrar y dice por qué: ícono, título, descripción y, si hay salida, un botón. */
export default function StateCard(props: Props) {
  return (
    <div
      class={styles.card}
      data-compact={props.compact ? '' : undefined}
      role="status"
    >
      <props.icon class={styles.icon} />
      {/* Compacta vive dentro de un panel o una lista: un `<p>`, para no sumar un encabezado a su esquema. */}
      <Show
        when={props.compact}
        fallback={<h2 class={styles.title}>{props.title}</h2>}
      >
        <p class={styles.title}>{props.title}</p>
      </Show>
      <Show when={props.description}>
        <p class={styles.description}>{props.description}</p>
      </Show>
      <Show when={props.action}>
        {(action) => (
          <Button
            class={styles.action}
            icon={action().icon}
            size={props.compact ? 'sm' : 'md'}
            href={action().href}
            onClick={action().onClick}
          >
            {action().label}
          </Button>
        )}
      </Show>
    </div>
  );
}
