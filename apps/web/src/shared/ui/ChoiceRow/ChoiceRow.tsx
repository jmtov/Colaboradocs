import { useOverlay } from '@colaboradocs/review-ui';
import ChoiceSheet from '@/shared/ui/ChoiceSheet/ChoiceSheet';
import type { Choice } from '@/shared/ui/ChoiceSheet/ChoiceSheet.types';
import PickRow from '@/shared/ui/FieldGroup/PickRow';

type Props = {
  /** El rótulo de la fila («Etiqueta», «Estado»…). */
  label: string;
  /** «Tareas», «Documentos»…: sobre el título de la hoja de opciones. */
  kicker: string;
  options: Choice[];
  /** El id elegido; `null` es «ninguno». */
  value: string | null;
  /** El rótulo de «ninguno» («Todas», «Todos»); sin esto, siempre hay una opción elegida. */
  noneLabel?: string;
  /** Cambió lo elegido; `null` si se eligió «ninguno». */
  onChange: (id: string | null) => void;
  placeholder?: string;
};

/** Una fila de un grupo de campos cuyo valor se elige en una hoja inferior con las opciones (con buscador si son muchas). */
export default function ChoiceRow(props: Props) {
  const overlay = useOverlay();
  const shown = () =>
    props.options.find((option) => option.id === props.value)?.label ??
    props.noneLabel ??
    '';

  async function pick() {
    const result = await overlay.sheet(ChoiceSheet, {
      kicker: props.kicker,
      title: props.label,
      options: props.options,
      current: props.value,
      noneLabel: props.noneLabel,
      placeholder: props.placeholder,
    });
    if (result) props.onChange(result.id);
  }

  return (
    <PickRow
      label={props.label}
      value={shown()}
      empty={props.value === null && props.noneLabel !== undefined}
      onPick={() => void pick()}
    />
  );
}
