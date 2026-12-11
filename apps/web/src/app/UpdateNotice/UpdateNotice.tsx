import { Button } from '@colaboradocs/review-ui';
import RefreshIcon from 'lucide-solid/icons/rotate-cw';
import { createEffect, createSignal } from 'solid-js';
import { offline } from '@/shared/offline/offline';
import styles from './UpdateNotice.module.css';

type Props = {
  /** Hay una versión nueva guardada. Por omisión, lo que dice el kit. */
  available?: () => boolean;
  /** Pasa a la versión nueva y recarga la página. */
  apply?: () => void;
};

/**
 * Avisa que hay una versión nueva. No la aplica sola: recargar puede cortar lo que se esté
 * escribiendo, así que lo decide la persona. «Luego» lo oculta hasta la próxima carga.
 * Es un `popover` manual (capa superior) para verse también encima de una hoja abierta.
 */
export default function UpdateNotice(props: Props) {
  const available = () => (props.available ?? (() => offline.state.update))();
  const apply = () => (props.apply ?? offline.apply)();
  const [later, setLater] = createSignal(false);
  const visible = () => available() && !later();
  let host!: HTMLDivElement;

  createEffect(() => {
    // Sin soporte de `popover` (navegadores viejos) queda como un `fixed` normal.
    if (typeof host.showPopover !== 'function') return;
    if (visible() && !host.matches(':popover-open')) host.showPopover();
    if (!visible() && host.matches(':popover-open')) host.hidePopover();
  });

  return (
    <div ref={host} popover="manual" class={styles.host}>
      {visible() && (
        <div class={styles.notice} role="status">
          <span class={styles.message}>Hay una versión nueva.</span>
          <Button
            icon={RefreshIcon}
            size="sm"
            variant="primary"
            onClick={apply}
          >
            Actualizar
          </Button>
          <button
            type="button"
            class={styles.later}
            onClick={() => setLater(true)}
          >
            Luego
          </button>
        </div>
      )}
    </div>
  );
}
