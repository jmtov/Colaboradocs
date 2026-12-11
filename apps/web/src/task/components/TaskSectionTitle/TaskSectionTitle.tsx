import type { JSX } from 'solid-js';
import styles from './TaskSectionTitle.module.css';

/** El título de una parte del detalle de la tarea («Descripción», «Comentarios (2)»): mayúsculas pequeñas, como el rótulo de la hoja. */
export default function TaskSectionTitle(props: { children: JSX.Element }) {
  return <h3 class={styles.title}>{props.children}</h3>;
}
