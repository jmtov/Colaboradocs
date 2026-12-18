import { type JSX, Show } from 'solid-js';
import styles from './PresenceMark.module.css';

type Props = {
  active: boolean;
  /** La foto sobre cuya esquina va la marca. */
  children: JSX.Element;
};

/** Una foto con un cuadrito verde en su esquina cuando la persona está conectada. */
export default function PresenceMark(props: Props) {
  return (
    <span class={styles.mark}>
      {props.children}
      <Show when={props.active}>
        <span
          class={styles.dot}
          role="img"
          aria-label="Conectado ahora"
          title="Conectado ahora"
        />
      </Show>
    </span>
  );
}
