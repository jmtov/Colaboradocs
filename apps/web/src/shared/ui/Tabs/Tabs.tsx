import { PageTabs } from '@enrique/ui';
import type { Component } from 'solid-js';
import { navigate } from '@/shared/router/router';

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

/** `PageTabs` sobre rutas: son enlaces (atrás, recargar y compartir funcionan) y navegan sin recargar. */
export default function Tabs(props: Props) {
  return (
    <PageTabs
      label={props.label}
      roomy={props.roomy}
      active={props.current}
      tabs={props.tabs.map((entry) => ({
        key: entry.key,
        name: entry.label,
        href: entry.href,
        icon: entry.icon,
        count: entry.count ?? undefined,
      }))}
      onSelect={(key) => {
        const entry = props.tabs.find((tab) => tab.key === key);
        if (entry) navigate(entry.href, { tab: true });
      }}
    />
  );
}
