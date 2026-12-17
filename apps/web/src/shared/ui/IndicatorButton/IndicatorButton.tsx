import { Button } from '@enrique/ui';
import { type Component, Show } from 'solid-js';
import { MAX_INDICATOR_COUNT } from './IndicatorButton.constants';
import styles from './IndicatorButton.module.css';

type Props = {
  icon: Component;
  /** Nombre accesible y tooltip; tiene que decir la cuenta, el indicador es solo visual. */
  label: string;
  /** Con 0 no se muestra nada. */
  count: number;
  onClick: () => void;
};

/**
 * Un botón de solo ícono con un contador montado en su esquina. El contador no ocupa lugar: el
 * botón mide lo mismo que sus vecinos, haya o no algo que contar.
 */
export default function IndicatorButton(props: Props) {
  return (
    <span class={styles.wrap}>
      <Button
        icon={props.icon}
        size="sm"
        label={props.label}
        onClick={props.onClick}
      />
      <Show when={props.count > 0}>
        <span class={styles.indicator} aria-hidden="true">
          {props.count > MAX_INDICATOR_COUNT
            ? `${MAX_INDICATOR_COUNT}+`
            : props.count}
        </span>
      </Show>
    </span>
  );
}
