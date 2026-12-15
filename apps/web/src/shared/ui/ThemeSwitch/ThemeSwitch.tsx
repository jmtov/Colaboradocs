import { SegmentedControl } from '@enrique/ui';
import MonitorIcon from 'lucide-solid/icons/monitor';
import MoonIcon from 'lucide-solid/icons/moon';
import SunIcon from 'lucide-solid/icons/sun';
import { createSignal } from 'solid-js';
import styles from './ThemeSwitch.module.css';
import { applyTheme, readTheme, type Theme } from './theme.utils';

const OPTIONS = [
  { id: 'auto', name: 'Auto', icon: MonitorIcon },
  { id: 'light', name: 'Claro', icon: SunIcon },
  { id: 'dark', name: 'Oscuro', icon: MoonIcon },
] as const satisfies readonly { id: Theme; name: string; icon: unknown }[];

export default function ThemeSwitch(props: {
  /** Ocupa todo el ancho de su contenedor, con las tres opciones repartidas. */
  fill?: boolean;
}) {
  const [theme, setTheme] = createSignal<Theme>(readTheme());

  function choose(value: Theme) {
    applyTheme(value);
    setTheme(value);
  }

  return (
    <SegmentedControl
      aria-label="Tema"
      options={OPTIONS}
      value={theme()}
      onChange={choose}
      class={props.fill ? styles.fill : undefined}
    />
  );
}
