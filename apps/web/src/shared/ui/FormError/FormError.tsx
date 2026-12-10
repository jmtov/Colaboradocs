import AlertIcon from 'lucide-solid/icons/circle-exclamation-point';
import { createEffect, createSignal } from 'solid-js';
import styles from './FormError.module.css';

/**
 * El error de todo el formulario (lo que no es de un campo: el servidor, la red, un permiso): una caja roja con
 * ícono. Se despliega con una animación y se pliega al quitar el mensaje, sin saltos en lo de abajo.
 */
export default function FormError(props: { message?: string }) {
  // El texto se queda mientras la caja se pliega.
  const [shown, setShown] = createSignal(props.message ?? '');
  createEffect(() => {
    if (props.message) setShown(props.message);
  });

  return (
    <div class={styles.wrap} data-open={props.message ? '' : undefined}>
      <div class={styles.clip}>
        <p class={styles.box} role={props.message ? 'alert' : undefined}>
          <AlertIcon class={styles.icon} aria-hidden="true" />
          {shown()}
        </p>
      </div>
    </div>
  );
}
