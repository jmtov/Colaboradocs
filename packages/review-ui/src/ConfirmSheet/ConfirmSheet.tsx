import { Sheet, type SheetLayerProps } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import Button from '../Button/Button';
import styles from './ConfirmSheet.module.css';

type Props = SheetLayerProps<boolean> & {
  title: string;
  message: string;
  confirmLabel: string;
  /** Acción destructiva: el botón de confirmar va en rojo. */
  danger?: boolean;
};

/** Pide confirmar una acción. Resuelve `true` si se confirma y `false` si se cancela. */
export default function ConfirmSheet(props: Props) {
  return (
    <Sheet
      open={props.open}
      subtitle="Confirmar"
      title={props.title}
      closeButton
      onClose={() => props.close(false)}
    >
      <div class={styles.content}>
        <p class={styles.message}>{props.message}</p>
        <div class={styles.row}>
          <Button icon={CloseIcon} onClick={() => props.close(false)}>
            Cancelar
          </Button>
          <Button
            icon={CheckIcon}
            variant={props.danger ? 'dangerSolid' : 'primary'}
            onClick={() => props.close(true)}
          >
            {props.confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
