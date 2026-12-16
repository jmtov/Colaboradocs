import { Button, StickyFooter } from '@enrique/ui';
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
  /** Pegados al borde de abajo de la hoja mientras el formulario se desplaza (se sueltan con el teclado abierto), con `StickyFooter` de la lib. */
  sticky?: boolean;
};

/**
 * Los botones al pie de un formulario: cancelar y la acción principal. La principal nunca se deshabilita:
 * si falta algo, el formulario dice qué.
 */
export default function FormActions(props: Props) {
  const buttons = () => (
    <>
      <Show when={props.onCancel}>
        {(cancel) => (
          <Button icon={CloseIcon} onClick={cancel()}>
            Cancelar
          </Button>
        )}
      </Show>
      <Button icon={CheckIcon} variant="solid" onClick={props.onSubmit}>
        {props.submitLabel}
      </Button>
    </>
  );

  return (
    <Show
      when={props.sticky}
      fallback={<div class={styles.row}>{buttons()}</div>}
    >
      <StickyFooter class={styles.row}>{buttons()}</StickyFooter>
    </Show>
  );
}
