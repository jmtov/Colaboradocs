import { Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { Show } from 'solid-js';
import styles from './FormActions.module.css';

type Props = {
  /** El texto de la acción principal («Guardar», «Crear etiqueta»). */
  submitLabel: string;
  onSubmit: () => void;
  /** Sin esto no hay botón de cancelar (el formulario va dentro de algo que ya tiene su cierre). */
  onCancel?: () => void;
};

/**
 * Los botones al pie de un formulario: cancelar y la acción principal. La principal nunca se deshabilita:
 * si falta algo, el formulario dice qué.
 */
export default function FormActions(props: Props) {
  return (
    <div class={styles.row}>
      <Show when={props.onCancel}>
        {(cancel) => (
          <Button icon={CloseIcon} onClick={cancel()}>
            Cancelar
          </Button>
        )}
      </Show>
      <Button icon={CheckIcon} variant="primary" onClick={props.onSubmit}>
        {props.submitLabel}
      </Button>
    </div>
  );
}
