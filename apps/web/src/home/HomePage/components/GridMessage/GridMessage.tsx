import type { JSX } from 'solid-js';
import styles from './GridMessage.module.css';

/** Ocupa toda la fila de la grilla con un `EmptyState` dentro («Todavía no hay…», «Ningún … coincide»). */
export default function GridMessage(props: { children: JSX.Element }) {
  return <li class={styles.message}>{props.children}</li>;
}
