import type { JSX } from 'solid-js';
import styles from './ActionIsland.module.css';

/** Un bloque flotante que agrupa acciones relacionadas, sin barra detrás. */
export default function ActionIsland(props: {
  children: JSX.Element;
  class?: string;
}) {
  return (
    <div class={[styles.island, props.class].filter(Boolean).join(' ')}>
      {props.children}
    </div>
  );
}
