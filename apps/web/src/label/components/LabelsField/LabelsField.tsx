import { MAX_LABELS_PER_ITEM } from '@colaboradocs/review-core';
import { Show } from 'solid-js';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { useLabelPicker } from '../../hooks/useLabelPicker.hooks';

type Props = {
  /** Sobre el título de la hoja de selección («Tareas», «Documentos»…). */
  kicker: string;
  /** Los ids elegidos. */
  value: string[];
  onChange: (ids: string[]) => void;
};

/**
 * La fila «Etiquetas» de un formulario: elegir varias del catálogo. Quien administra etiquetas puede, desde la propia
 * lista, crear una nueva y editar o borrar las que hay. Sin etiquetas y sin permiso para crear, no se muestra.
 */
export default function LabelsField(props: Props) {
  const picker = useLabelPicker();

  return (
    <Show when={picker.hasLabels() || picker.canManage()}>
      <ItemSelectField
        label="Etiquetas"
        kicker={props.kicker}
        placeholder="Ninguna"
        selection="multiple"
        items={picker.items()}
        groups={picker.groups()}
        value={props.value}
        onChange={props.onChange}
        sheet={{
          max: MAX_LABELS_PER_ITEM,
          searchLabel: 'Buscar etiquetas',
          ungroupedTitle: 'Sin grupo',
          // Lo borrado deja de estar elegido.
          ...picker.sheetActions((id) =>
            props.onChange(props.value.filter((item) => item !== id)),
          ),
        }}
      />
    </Show>
  );
}
