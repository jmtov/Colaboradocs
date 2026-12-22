import { For, type JSX, onCleanup, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { BLUR_LAYER_COUNT, BLUR_LAYERS } from './HeaderSection.constants';
import styles from './HeaderSection.module.css';
import { noticesSlot, trackHeaderSection } from './notices';

type Props = {
  /** El encabezado de la página (un `<header>`). */
  children: JSX.Element;
  /** Sin fondo sólido ni barra: el contenido se desvanece por debajo de los bloques. */
  floating?: boolean;
  /** Con `floating`: sin desvanecido ni blur detrás de los bloques (p. ej. sobre contenido que no es del color de la página). Por omisión se pinta. */
  fade?: boolean;
  /** Sin las barras de aviso de la app (sin conexión, cambios sin guardar): para una página que se abre sin sesión. */
  notices?: boolean;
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
      <Show when={props.notices !== false && noticesSlot()}>
        {(notices) => <Dynamic component={notices()} />}
      </Show>
      <Show when={props.floating && props.fade !== false}>
        <div
          class={styles.fade}
          // biome-ignore lint/plugin: el número de capas es un dato de runtime (`HeaderSection.constants.ts`)
          style={{ '--layers': BLUR_LAYER_COUNT }}
          aria-hidden="true"
        >
          <For each={BLUR_LAYERS}>
            {(layer) => (
              // biome-ignore lint/plugin: la capa que es, dato de runtime
              <span class={styles.layer} style={{ '--layer': layer }} />
            )}
          </For>
        </div>
      </Show>
      {props.children}
    </div>
  );
}
