import type { JSX } from 'solid-js';
import { useTabContent } from './TabContent.hooks';
import styles from './TabContent.module.css';

type Props<K extends string> = {
  /** La sección que pide la URL. */
  current: K;
  /** El lugar de cada sección, de izquierda a derecha: decide hacia dónde se desliza el contenido. */
  order: Record<K, number>;
  /** Dibuja la sección que se **muestra** (va un paso por detrás de `current` mientras anima). */
  children: (shown: () => K) => JSX.Element;
};

/** El contenido de unos tabs: al cambiar de tab, el que sale se desvanece y se desliza hacia donde queda su tab, y el nuevo entra del lado contrario. */
export default function TabContent<K extends string>(props: Props<K>) {
  const content = useTabContent(
    () => props.current,
    () => props.order,
  );

  return (
    <div
      ref={content.refs.content}
      class={styles.content}
      data-phase={content.phase()}
      data-dir={content.direction() === 1 ? 'forward' : 'back'}
    >
      {props.children(content.shown)}
    </div>
  );
}
