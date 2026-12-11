import { type Component, type JSX, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import styles from './Title.module.css';

type Props = {
  /** Un icono antes del texto. Toma el color del texto, o el de `--title-icon-color` si quien lo usa lo define. */
  icon?: Component<{ class?: string }>;
  /** Un subtítulo chico, en mono y apagado: una cuenta («(2)», «3»). Sin él, nada. */
  note?: string | number | null;
  children: JSX.Element;
};

/** El título de las secciones plegables y de los tabs: icono (opcional) y texto, con el mismo tamaño en todos lados. */
export default function Title(props: Props) {
  return (
    <span class={styles.title}>
      <Show when={props.icon}>
        {(icon) => <Dynamic component={icon()} class={styles.icon} />}
      </Show>
      <span class={styles.text}>{props.children}</span>
      <Show when={props.note !== undefined && props.note !== null}>
        <span class={styles.note}>{props.note}</span>
      </Show>
    </span>
  );
}
