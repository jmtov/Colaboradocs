import type { JSX } from 'solid-js';
import styles from './StatePage.module.css';

/** El marco de una pantalla que no tiene nada que mostrar (cargando falló, no existe): centrado, con su `EmptyState` dentro. */
export default function StatePage(props: { children: JSX.Element }) {
  return <main class={styles.page}>{props.children}</main>;
}
