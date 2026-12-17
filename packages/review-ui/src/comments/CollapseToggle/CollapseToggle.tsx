import ChevronDownIcon from 'lucide-solid/icons/chevron-down';
import type { JSX } from 'solid-js';
import styles from './CollapseToggle.module.css';

type Props = {
  open: boolean;
  onToggle: () => void;
  /** Va dentro de un título de sección: toma su letra. */
  title?: boolean;
  children: JSX.Element;
};

/** Lo que pliega una lista: el texto y, a su derecha, el chevron. Como el `Collapsible` de la app, con la letra de los comentarios. */
export default function CollapseToggle(props: Props) {
  return (
    <button
      type="button"
      class={styles.toggle}
      classList={{ [styles.title]: props.title }}
      aria-expanded={props.open}
      onClick={() => props.onToggle()}
    >
      {props.children}
      <ChevronDownIcon class={styles.chevron} aria-hidden="true" />
    </button>
  );
}
