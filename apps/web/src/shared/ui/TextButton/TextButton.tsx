import type { JSX } from 'solid-js';
import styles from './TextButton.module.css';

type Props = {
  onClick: () => void;
  /** Con una línea fija debajo (un enlace que ya se ve como tal); sin ella, la línea aparece al pasar el cursor. */
  resting?: boolean;
  /** Para dar tamaño o peso al texto (la forma de la tarjeta, por ejemplo). */
  class?: string;
  children: JSX.Element;
};

/** Un botón que se ve como texto; su línea (una por renglón) aparece o se vuelve más fuerte creciendo desde la izquierda. */
export default function TextButton(props: Props) {
  return (
    <button
      type="button"
      data-flat
      data-text
      class={`${styles.button} ${props.resting ? styles.resting : ''} ${props.class ?? ''}`}
      onClick={() => props.onClick()}
    >
      <span class={styles.text}>{props.children}</span>
    </button>
  );
}
