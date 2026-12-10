import { useOverlay } from '@colaboradocs/review-ui';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';
import styles from './FieldInput.module.css';

type Props = {
  title: string;
  items: SelectItem[];
  /** El id elegido ('' si ninguno). */
  value: string;
  onChange: (id: string) => void;
};

/** Un campo de opciones del panel de la slide: muestra la elegida y abre la hoja de selección (nada de `<select>` nativo). */
export default function OptionButton(props: Props) {
  const overlay = useOverlay();
  const shown = () =>
    props.items.find((item) => item.id === props.value)?.title ??
    props.items[0]?.title ??
    '—';

  async function pick() {
    const ids = await overlay.sheet(SelectSheet, {
      kicker: 'Slide',
      title: props.title,
      items: props.items,
      selection: 'single' as const,
      selected: [props.value],
    });
    if (ids?.[0] !== undefined) props.onChange(ids[0]);
  }

  return (
    <button
      type="button"
      class={`${styles.input} ${styles.select}`}
      aria-haspopup="dialog"
      onClick={() => void pick()}
    >
      {shown()}
    </button>
  );
}
