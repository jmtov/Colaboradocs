import { createEffect, onMount } from 'solid-js';
import { FieldRow } from '../FieldGroup/FieldGroup';
import fieldStyles from '../FieldGroup/FieldInput.module.css';
import styles from './TextAreaField.module.css';

type Props = {
  label: string;
  value: string;
  onInput: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  /** Qué está mal en este campo; la fila se tiñe de rojo y lo dice. */
  error?: string;
  /** El elemento, para llevarle el cursor si el formulario lo pide. */
  ref?: (element: HTMLTextAreaElement) => void;
};

/**
 * Una fila de un grupo con un texto de varias líneas (descripción, definición, referencia): su alto sigue a las líneas
 * del texto y no se puede estirar ni cambiar el ancho; la etiqueta queda alineada con la primera línea.
 */
export default function TextAreaField(props: Props) {
  let element: HTMLTextAreaElement | undefined;
  // Sin `field-sizing` (Firefox por ahora), el alto se ajusta a mano.
  const native =
    typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');

  function resize() {
    if (native || !element) return;
    element.style.height = 'auto';
    if (element.scrollHeight > 0) {
      element.style.height = `${element.scrollHeight}px`;
    }
  }
  onMount(resize);
  createEffect(() => {
    props.value;
    resize();
  });

  return (
    <FieldRow label={props.label} error={props.error}>
      <textarea
        ref={(node) => {
          element = node;
          props.ref?.(node);
        }}
        class={`${fieldStyles.input} ${styles.area}`}
        rows={1}
        value={props.value}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        aria-invalid={props.error ? 'true' : undefined}
        onInput={(event) => props.onInput(event.currentTarget.value)}
      />
    </FieldRow>
  );
}
