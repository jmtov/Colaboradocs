import ChevronRightIcon from 'lucide-solid/icons/chevron-right';
import type { JSX } from 'solid-js';
import { FieldRow } from './FieldGroup';
import fieldStyles from './FieldInput.module.css';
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

/** Una fila de un grupo cuyo valor se elige en una hoja inferior (con un botón plano: sin la sombra larga). */
export default function PickRow(props: Props) {
  return (
    <FieldRow label={props.label} error={props.error}>
      <button
        type="button"
        data-flat
        data-empty={props.empty ? '' : undefined}
        class={`${fieldStyles.input} ${styles.pick}`}
        aria-haspopup="dialog"
        aria-invalid={props.error ? 'true' : undefined}
        onClick={() => props.onPick()}
      >
        {props.leading}
        {props.value}
        <ChevronRightIcon class={styles.chevron} aria-hidden="true" />
      </button>
    </FieldRow>
  );
}
