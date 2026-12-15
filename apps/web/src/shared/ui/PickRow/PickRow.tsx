import { FieldRow } from '@enrique/ui';
import ChevronRightIcon from 'lucide-solid/icons/chevron-right';
import type { JSX } from 'solid-js';
import styles from './PickRow.module.css';

type Props = {
  label: string;
  /** Lo que está elegido ahora, tal como se muestra. */
  value: string;
  /** Nada elegido: el valor («Ninguna», «Nadie») se ve como un placeholder. */
  empty?: boolean;
  /** Una marca (icono, muestra de color) antes del valor. */
  leading?: JSX.Element;
  /** Qué está mal en este campo; la fila se tiñe de rojo y lo dice. */
  error?: string;
  /** Abre la hoja con las opciones. */
  onPick: () => void;
};

/** Una fila de un grupo cuyo valor se elige en una hoja: la fila entera es el botón, como `SelectRow`, pero con la hoja que abre quien la usa. */
export default function PickRow(props: Props) {
  return (
    <FieldRow
      as="button"
      popup="dialog"
      label={props.label}
      error={props.error}
      onClick={() => props.onPick()}
    >
      <span
        data-part="select-row-value"
        data-empty={props.empty ? '' : undefined}
        class={styles.value}
      >
        {props.leading}
        {props.value}
      </span>
      <ChevronRightIcon class={styles.chevron} aria-hidden="true" />
    </FieldRow>
  );
}
