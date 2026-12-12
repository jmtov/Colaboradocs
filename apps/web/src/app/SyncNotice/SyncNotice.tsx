import AlertIcon from 'lucide-solid/icons/circle-exclamation-point';
import UploadIcon from 'lucide-solid/icons/cloud-upload';
import { Show } from 'solid-js';
import { countChanges } from '@/app/SyncSheet/SyncSheet.utils';
import { useSyncNotice } from './SyncNotice.hooks';
import styles from './SyncNotice.module.css';

/**
 * Franja arriba cuando hay cambios hechos sin conexión que no están en el servidor: si alguno no se pudo
 * enviar, lo dice primero (pide atención); si solo esperan, avisa que se envían al volver la conexión.
 * Tocarla abre la bandeja con cada cambio.
 */
export default function SyncNotice() {
  const notice = useSyncNotice();

  return (
    <Show when={notice.stuck() > 0 || notice.waiting() > 0}>
      <button
        type="button"
        class={styles.notice}
        data-stuck={notice.stuck() > 0 ? '' : undefined}
        onClick={notice.open}
      >
        <Show
          when={notice.stuck() > 0}
          fallback={
            <>
              <UploadIcon class={styles.icon} aria-hidden="true" />
              <span>
                {countChanges(notice.waiting())} sin enviar · se envían al
                volver la conexión
              </span>
            </>
          }
        >
          <AlertIcon class={styles.icon} aria-hidden="true" />
          <span>
            {countChanges(notice.stuck())} no se pudo sincronizar · Revisar
          </span>
        </Show>
      </button>
    </Show>
  );
}
