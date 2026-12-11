import AlertIcon from 'lucide-solid/icons/circle-exclamation-point';
import type { JSX } from 'solid-js';
import { createEffect, createSignal, Show } from 'solid-js';
import SectionTitle from '../SectionTitle/SectionTitle';
import styles from './FieldGroup.module.css';

type GroupProps = {
  /** Rótulo del grupo, en mayúsculas pequeñas arriba de la caja; sin él, si ya lo dice lo de alrededor. */
  title?: string;
  /** Una línea que explica el grupo, debajo de la caja. */
  hint?: string;
  children: JSX.Element;
};

/** Un grupo de filas «etiqueta … valor» dentro de una caja con líneas finas. */
export function FieldGroup(props: GroupProps) {
  return (
    <div class={styles.group}>
      <Show when={props.title}>
        <SectionTitle inset>{props.title}</SectionTitle>
      </Show>
      <div class={styles.box}>{props.children}</div>
      <Show when={props.hint}>
        <FieldHint>{props.hint}</FieldHint>
      </Show>
    </div>
  );
}

/**
 * La nota que explica un grupo de campos, bajo su caja. Lleva el mismo margen lateral que las filas, para que su texto
 * quede alineado con el de las etiquetas. `FieldGroup` la pone sola con `hint`; suelta sirve para una nota bajo algo que no es un grupo.
 */
export function FieldHint(props: { children: JSX.Element }) {
  return <p class={styles.hint}>{props.children}</p>;
}

type RowProps = {
  label: string;
  /** Qué está mal en este campo; sin esto, el campo está bien. El mensaje se despliega bajo la fila. */
  error?: string;
  /** El campo (normalmente un `<input>` con `class={fieldStyles.input}`) y lo que lo acompañe. */
  children: JSX.Element;
};

/**
 * Una fila del grupo: tocar la etiqueta lleva al campo. Con `error`, la fila se tiñe de rojo, la etiqueta
 * lleva un ícono de alerta y el mensaje se despliega debajo con una animación (la fila de abajo no salta).
 */
export function FieldRow(props: RowProps) {
  // El mensaje se queda mientras la fila se pliega: si no, el texto desaparecería antes de acabar de cerrarse.
  const [message, setMessage] = createSignal(props.error ?? '');
  createEffect(() => {
    if (props.error) setMessage(props.error);
  });

  return (
    <div class={styles.item} data-invalid={props.error ? '' : undefined}>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: el campo llega como `children` */}
      <label class={styles.row}>
        <span class={styles.label}>{props.label}</span>
        {props.children}
      </label>
      <div class={styles.errorWrap} data-open={props.error ? '' : undefined}>
        <div class={styles.error} role={props.error ? 'alert' : undefined}>
          <AlertIcon class={styles.alert} aria-hidden="true" />
          {message()}
        </div>
      </div>
    </div>
  );
}

/** Un rótulo suelto, con el mismo aspecto que el de un grupo (para lo que no son filas). */
export function FieldTitle(props: { children: string }) {
  return <SectionTitle as="h3">{props.children}</SectionTitle>;
}
