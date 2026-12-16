import { Sheet } from '@enrique/ui';
import type { JSX } from 'solid-js';
import styles from './FormSheet.module.css';

type Props = {
  open: boolean;
  /** Sobre el título («Tareas», «Etiquetas»…). */
  kicker: string;
  title: string;
  onClose: () => void;
  /** Ocupa toda la pantalla, hasta el borde de arriba (para formularios largos). */
  fullScreen?: boolean;
  /** El formulario (un `XxxForm`): la hoja no sabe nada de sus campos. */
  children: JSX.Element;
};

/** La hoja que aloja un formulario de entidad: solo el marco (título, cierre, espaciado). Lo demás es del formulario. */
export default function FormSheet(props: Props) {
  return (
    <Sheet
      open={props.open}
      subtitle={props.kicker}
      title={props.title}
      onClose={props.onClose}
      fullScreen={props.fullScreen}
      edgeToEdge={props.fullScreen}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>{props.children}</div>
    </Sheet>
  );
}
