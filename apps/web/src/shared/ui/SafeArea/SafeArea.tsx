import type { JSX } from 'solid-js';
import styles from './SafeArea.module.css';

export type SafeEdge = 'top' | 'right' | 'bottom' | 'left';

/**
 * Contenedor que respeta el área segura del teléfono (notch, barra de estado, indicador de inicio) en
 * los lados que se le piden, con padding. Los fondos sangran hasta el borde; lo que se lee o se toca
 * va dentro de uno de estos.
 */
export default function SafeArea(props: {
  edges: SafeEdge[];
  children?: JSX.Element;
  class?: string;
}) {
  const classes = () =>
    [...props.edges.map((edge) => styles[edge]), props.class]
      .filter(Boolean)
      .join(' ');
  return <div class={classes()}>{props.children}</div>;
}
