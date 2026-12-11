import { useOverlay } from '@colaboradocs/review-ui';
import { Dynamic } from 'solid-js/web';
import PickRow from '@/shared/ui/FieldGroup/PickRow';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import type {
  ManageItems,
  SelectGroup,
  SelectItem,
  SelectMode,
  SelectSelection,
} from '@/shared/ui/SelectSheet/SelectSheet.types';
import { summarizeSelection } from '@/shared/ui/SelectSheet/SelectSheet.utils';
import styles from './ItemSelectField.module.css';

type Props = {
  /** El rótulo de la fila («Responsable», «Etiquetas»…). */
  label: string;
  /** «Tareas», «Documentos»…: sobre el título de la hoja. */
  kicker?: string;
  /** Lo que se lee cuando no hay nada elegido («Nadie», «Todos», «Elegir…»). */
  placeholder: string;
  /** Cuántos títulos se muestran en la fila; el resto, «+N» (por omisión 2). */
  maxShown?: number;
  items: SelectItem[];
  /** Muestra el icono o la marca de lo elegido junto al valor (para iconos y colores). */
  showLeading?: boolean;
  groups?: SelectGroup[];
  selection: SelectSelection;
  /** Los ids elegidos (en única, uno o ninguno). */
  value: string[];
  /** Qué está mal en este campo (el formulario lo valida); la fila se tiñe de rojo y lo dice. */
  error?: string;
  onChange: (ids: string[]) => void;
  /** Opciones de la hoja que se abre; ver `SelectSheetProps`. */
  sheet?: {
    title?: string;
    description?: string;
    mode?: SelectMode;
    noneLabel?: string;
    max?: number;
    searchLabel?: string;
    ungroupedTitle?: string;
    emptyLabel?: string;
    confirmLabel?: string;
    create?: { label: string; run: () => Promise<SelectItem | undefined> };
    manage?: ManageItems;
  };
};

/** Una fila de un formulario que muestra lo elegido y, al tocarla, abre la hoja de selección. */
export default function ItemSelectField(props: Props) {
  const overlay = useOverlay();

  async function pick() {
    const result = await overlay.sheet(SelectSheet, {
      kicker: props.kicker,
      title: props.sheet?.title ?? props.label,
      description: props.sheet?.description,
      items: props.items,
      groups: props.groups,
      selection: props.selection,
      mode: props.sheet?.mode,
      selected: props.value,
      noneLabel: props.sheet?.noneLabel,
      max: props.sheet?.max,
      searchLabel: props.sheet?.searchLabel,
      ungroupedTitle: props.sheet?.ungroupedTitle,
      emptyLabel: props.sheet?.emptyLabel,
      confirmLabel: props.sheet?.confirmLabel,
      create: props.sheet?.create,
      manage: props.sheet?.manage,
      // En múltiple con `tap`, cada toque llega aquí; cerrar sin más no cambia nada.
      onChange: props.onChange,
    });
    if (result) props.onChange(result);
  }

  /** Con un solo elemento elegido, su icono o su marca acompañan al valor. */
  const leading = () => {
    if (!props.showLeading || props.value.length !== 1) return undefined;
    const item = props.items.find(
      (candidate) => candidate.id === props.value[0],
    );
    if (item?.leading) return item.leading();
    const icon = item?.icon;
    return icon ? (
      <Dynamic component={icon} class={styles.leading} />
    ) : undefined;
  };

  return (
    <PickRow
      leading={leading()}
      label={props.label}
      value={summarizeSelection(
        props.items,
        props.value,
        props.maxShown ?? 2,
        props.placeholder,
      )}
      empty={props.value.length === 0}
      error={props.error}
      onPick={() => void pick()}
    />
  );
}
