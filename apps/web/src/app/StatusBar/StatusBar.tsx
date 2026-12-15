import { Button } from '@colaboradocs/review-ui';
import ChevronIcon from 'lucide-solid/icons/chevron-right';
import CloudOffIcon from 'lucide-solid/icons/cloud-off';
import RefreshIcon from 'lucide-solid/icons/refresh-cw';
import { Show } from 'solid-js';
import { countChanges } from '@/app/SyncSheet/SyncSheet.utils';
import { useStatusBar } from './StatusBar.hooks';
import styles from './StatusBar.module.css';

type Props = {
  /** Sin encabezado donde ir (`HeaderSection`), se fija arriba por su cuenta. */
  fixed?: boolean;
  /** Cuándo se guardó la copia que se está mostrando; null si todo viene del servidor. Por omisión, la del store. */
  savedAt?: () => number | null;
};

const formatter = new Intl.DateTimeFormat('es', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/**
 * La barra de estado, sobre el encabezado de la página (dentro de `HeaderSection`). Dice, según haga falta:
 * «Sin conexión» con la fecha de la copia que se muestra, y los cambios hechos sin conexión que no están en
 * el servidor («3 cambios sin guardar», o «1 no se pudo sincronizar» si alguno se rechazó). Tocar el texto abre
 * la hoja con cada cambio; el botón de la derecha intenta sincronizar ahora, con un punto mientras haya algo.
 */
export default function StatusBar(props: Props) {
  const bar = useStatusBar(props.savedAt);
  const changes = () => bar.stuck() + bar.waiting();

  return (
    <Show when={bar.copySavedAt() !== null || changes() > 0}>
      <div
        class={styles.bar}
        classList={{ [styles.fixed]: props.fixed }}
        data-stuck={bar.stuck() > 0 ? '' : undefined}
        role="status"
      >
        <Show
          when={changes() > 0}
          fallback={<OfflineLine at={bar.copySavedAt()} />}
        >
          <button type="button" class={styles.text} onClick={bar.openChanges}>
            <Show when={bar.copySavedAt()}>
              {(at) => <OfflineLine at={at()} />}
            </Show>
            <span class={styles.changes}>
              {bar.stuck() > 0
                ? `${countChanges(bar.stuck())} no se pudo sincronizar`
                : `${countChanges(bar.waiting())} sin guardar`}
              <ChevronIcon class={styles.chevron} aria-hidden="true" />
            </span>
          </button>
          <span class={styles.sync}>
            <Button
              icon={RefreshIcon}
              size="sm"
              aria-label="Sincronizar ahora"
              title="Sincronizar ahora"
              onClick={() => void bar.syncNow()}
            />
            <span class={styles.dot} aria-hidden="true" />
          </span>
        </Show>
      </div>
    </Show>
  );
}

function OfflineLine(props: { at: number | null }) {
  return (
    <Show when={props.at}>
      {(at) => (
        <span class={styles.offline}>
          <CloudOffIcon class={styles.icon} aria-hidden="true" />
          <span>Sin conexión · copia del {formatter.format(at())}</span>
        </span>
      )}
    </Show>
  );
}
