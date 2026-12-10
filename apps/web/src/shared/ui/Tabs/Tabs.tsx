import { type Component, For, Show } from 'solid-js';
import Link from '@/shared/router/Link';
import { useTabIndicator } from './Tabs.hooks';
import styles from './Tabs.module.css';

export type TabEntry = {
  key: string;
  label: string;
  href: string;
  /** Un ícono antes del nombre. */
  icon?: Component<{ class?: string }>;
  /** Un número junto al nombre; `null` o sin él, nada. */
  count?: number | null;
};

type Props = {
  /** El nombre de la barra: lo lee el lector de pantalla («Secciones»). */
  label: string;
  tabs: TabEntry[];
  /** La `key` del tab activo. */
  current: string;
  /** Los tabs con un ancho mínimo, para que no se vean apeñuscados. */
  roomy?: boolean;
};

/** Tabs de carpeta: enlaces a rutas (atrás, recargar y compartir funcionan) con una caja que desliza tras el activo. */
export default function Tabs(props: Props) {
  const indicator = useTabIndicator(() => [
    props.current,
    props.tabs.map((entry) => entry.count),
    props.tabs.length,
  ]);

  return (
    <div class={styles.bar}>
      <nav
        class={styles.tabs}
        aria-label={props.label}
        data-roomy={props.roomy ? '' : undefined}
        ref={indicator.setNav}
      >
        <For each={props.tabs}>
          {(entry) => (
            <Link
              tab
              href={entry.href}
              class={styles.tab}
              aria-current={props.current === entry.key ? 'page' : undefined}
            >
              <Show when={entry.icon}>
                {(Icon) => {
                  const TabIcon = Icon();
                  return <TabIcon class={styles.icon} />;
                }}
              </Show>
              {entry.label}
              <Show when={entry.count !== undefined && entry.count !== null}>
                <span class={styles.count}>{entry.count}</span>
              </Show>
            </Link>
          )}
        </For>
        <span class={styles.indicator} aria-hidden="true" />
      </nav>
    </div>
  );
}
