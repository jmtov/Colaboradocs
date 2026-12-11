import { Button } from '@colaboradocs/review-ui';
import DownloadIcon from 'lucide-solid/icons/circle-arrow-down';
import RefreshIcon from 'lucide-solid/icons/refresh-cw';
import CloseIcon from 'lucide-solid/icons/x';
import { createEffect, createSignal, Show } from 'solid-js';
import { offline } from '@/shared/offline/offline';
import styles from './UpdateNotice.module.css';

type Props = {
  /** Hay una versión nueva guardada. Por omisión, lo que dice el kit. */
  available?: () => boolean;
  /** Pasa a la versión nueva y recarga la página. */
  apply?: () => void;
};

/**
 * Avisa que hay una versión nueva: ícono, mensaje con su detalle, «Actualizar» (solo ícono) y cerrar.
 * No la aplica sola: recargar puede cortar lo que se esté escribiendo, así que lo decide la persona.
 * Cerrarlo lo oculta hasta la próxima carga. Es un `popover` manual (capa superior) para verse
 * también encima de una hoja abierta.
 */
export default function UpdateNotice(props: Props) {
  const available = () => (props.available ?? (() => offline.state.update))();
  const apply = () => (props.apply ?? offline.apply)();
  const [closed, setClosed] = createSignal(false);
  const visible = () => available() && !closed();
  let host!: HTMLDivElement;

  createEffect(() => {
    // Sin soporte de `popover` (navegadores viejos) queda como un `fixed` normal.
    if (typeof host.showPopover !== 'function') return;
    if (visible() && !host.matches(':popover-open')) host.showPopover();
    if (!visible() && host.matches(':popover-open')) host.hidePopover();
  });

  return (
    <div ref={host} popover="manual" class={styles.host}>
      <Show when={visible()}>
        <div class={styles.notice} role="status">
          <DownloadIcon class={styles.icon} aria-hidden="true" />
          <div class={styles.text}>
            <span class={styles.message}>Hay una versión nueva</span>
            <span class={styles.detail}>
              Actualiza para recargar la página.
            </span>
          </div>
          <Button
            icon={RefreshIcon}
            size="sm"
            variant="primary"
            aria-label="Actualizar"
            title="Actualizar"
            onClick={apply}
          />
          <Button
            icon={CloseIcon}
            size="sm"
            aria-label="Cerrar aviso"
            title="Cerrar aviso"
            onClick={() => setClosed(true)}
          />
        </div>
      </Show>
    </div>
  );
}
