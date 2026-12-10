import { BottomSheet } from '@colaboradocs/review-ui';
import type { JSX } from 'solid-js';
import styles from './FormSheet.module.css';

type Props = {
  open: boolean;
  /** Sobre el título («Tareas», «Etiquetas»…). */
  kicker: string;
  title: string;
  /** Crece hasta todo el alto de la pantalla antes de hacer scroll: para formularios largos. */
  tall?: boolean;
  onClose: () => void;
  /** El formulario (un `XxxForm`): la hoja no sabe nada de sus campos. */
  children: JSX.Element;
};

/** La hoja que aloja un formulario de entidad: solo el marco (título, cierre, espaciado). Lo demás es del formulario. */
export default function FormSheet(props: Props) {
  return (
    <BottomSheet
      open={props.open}
      kicker={props.kicker}
      title={props.title}
      compact
      tall={props.tall}
      onClose={props.onClose}
    >
      <div class={styles.content}>{props.children}</div>
    </BottomSheet>
  );
}
