import { type JSX, onCleanup, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import styles from './HeaderSection.module.css';
import { noticesSlot, trackHeaderSection } from './notices';

type Props = {
  /** El encabezado de la página (un `<header>`). */
  children: JSX.Element;
  /** Sin fondo sólido ni barra: el contenido se desvanece por debajo de los bloques. */
  floating?: boolean;
};

/**
 * Lo que queda pegado arriba al hacer scroll: las barras de aviso y, debajo, el encabezado de la página.
 * Juntos en una columna, así los avisos empujan al encabezado en vez de taparlo.
 */
export default function HeaderSection(props: Props) {
  trackHeaderSection.mount();
  onCleanup(trackHeaderSection.unmount);

  return (
    <div
      class={styles.section}
      classList={{ [styles.floating ?? '']: props.floating }}
    >
      <Show when={noticesSlot()}>
        {(notices) => <Dynamic component={notices()} />}
      </Show>
      {props.children}
    </div>
  );
}
