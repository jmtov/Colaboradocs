import type { IssuedPin } from '@colaboradocs/review-core';
import { Sheet, type SheetLayerProps } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import CopyIcon from 'lucide-solid/icons/copy';
import { Show } from 'solid-js';
import Button from '../../../Button/Button';
import { usePinResultSheet } from './PinResultSheet.hooks';
import styles from './PinResultSheet.module.css';

type Props = SheetLayerProps & {
  /** El PIN entregado al crear o regenerar. */
  issued: IssuedPin;
};

/** Muestra el PIN recién creado o regenerado. Es la única vez que se ve. */
export default function PinResultSheet(props: Props) {
  const sheet = usePinResultSheet();

  return (
    <Sheet
      open={props.open}
      subtitle="Accesos"
      title={`PIN de ${props.issued.reviewer.name}`}
      closeButton
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <output class={styles.pin}>{props.issued.pin}</output>
        <p class={styles.warn}>
          Es la única vez que se muestra. Mándaselo ahora; si se pierde, hay que
          regenerarlo.
        </p>
        <div class={styles.row}>
          <Button
            icon={sheet.copied() ? CheckIcon : CopyIcon}
            onClick={() => void sheet.copy(props.issued.pin)}
          >
            {sheet.copied() ? 'Copiado' : 'Copiar'}
          </Button>
          <Button
            icon={CheckIcon}
            variant="primary"
            onClick={() => props.close()}
          >
            Listo
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
