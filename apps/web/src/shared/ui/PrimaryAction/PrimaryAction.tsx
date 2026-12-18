import { Button } from '@enrique/ui';
import type { Component } from 'solid-js';
import { navigate } from '@/shared/router/router';
import styles from './PrimaryAction.module.css';

type Props = {
  icon: Component;
  /** El texto visible («Editar»). En el celular queda solo el ícono. */
  text: string;
  /** Nombre accesible si dice más que el texto («Editar el documento»). */
  label?: string;
  /** Con `href` es un enlace; sin él, llama a `onClick`. */
  href?: string;
  disabled?: boolean;
  onClick?: () => void;
};

/** La acción principal de un bloque, rellena. */
export default function PrimaryAction(props: Props) {
  return (
    <Button
      variant="solid"
      class={styles.action}
      icon={props.icon}
      size="sm"
      href={props.href}
      disabled={props.disabled}
      aria-label={props.label ?? props.text}
      title={props.label ?? props.text}
      data-flat
      onClick={() => (props.href ? navigate(props.href) : props.onClick?.())}
    >
      <span class={styles.text}>{props.text}</span>
    </Button>
  );
}
