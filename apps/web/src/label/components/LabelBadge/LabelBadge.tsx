import type { LabelColorId } from '@colaboradocs/review-core';
import { Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { LABEL_ICONS } from '../../label.constants';
import styles from './LabelBadge.module.css';

type Props = {
  icon: string | null;
  color: LabelColorId | null;
  /** Más grande, para la cabecera de la página de la etiqueta. */
  large?: boolean;
};

/** El cuadro con el icono de una etiqueta, teñido con su color; sin icono (o uno que ya no existe), no pinta nada. */
export default function LabelBadge(props: Props) {
  const entry = () => (props.icon ? LABEL_ICONS[props.icon] : undefined);
  return (
    <Show when={entry()}>
      {(found) => (
        <span
          class={styles.badge}
          classList={{ [styles.large]: props.large }}
          data-label-color={props.color ?? undefined}
          aria-hidden="true"
        >
          <Dynamic component={found().icon} class={styles.icon} />
        </span>
      )}
    </Show>
  );
}
