import type { JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import styles from './SectionTitle.module.css';

type Props = {
  children: JSX.Element;
  /** El nivel del encabezado, para quien lee con lector de pantalla (por omisión `h2`). Solo cambia la etiqueta: el aspecto es el mismo. */
  as?: 'h2' | 'h3';
  /** Con el margen lateral de una fila de campos: su texto queda alineado con las etiquetas de la caja que encabeza. */
  inset?: boolean;
};

/**
 * El título de una sección de un formulario o de un panel («Datos», «Descripción», «Responsables»): mono, en mayúsculas
 * pequeñas y apagado. Es el único estilo para esto; no se copia en cada pantalla.
 */
export default function SectionTitle(props: Props) {
  return (
    <Dynamic
      component={props.as ?? 'h2'}
      class={styles.title}
      data-inset={props.inset ? '' : undefined}
    >
      {props.children}
    </Dynamic>
  );
}
