import { BottomSheet, Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal } from 'solid-js';
import ChoiceRow from '@/shared/ui/ChoiceRow/ChoiceRow';
import { FieldGroup } from '@/shared/ui/FieldGroup/FieldGroup';
import styles from './LabelFiltersSheet.module.css';
import type { LabelFiltersSheetProps } from './LabelFiltersSheet.types';

/** Filtrar una lista que solo se filtra por etiqueta (las presentaciones). Resuelve con lo elegido, o sin resultado si se cierra sin aplicar. */
export default function LabelFiltersSheet(props: LabelFiltersSheetProps) {
  const [labelId, setLabelId] = createSignal(props.labelId);

  return (
    <BottomSheet
      open={props.open}
      kicker={props.kicker}
      title="Filtros"
      compact
      tall
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup title="Filtrar">
          <ChoiceRow
            label="Etiqueta"
            kicker={props.kicker}
            noneLabel="Todas"
            placeholder="Buscar etiquetas"
            value={labelId()}
            onChange={setLabelId}
            options={props.labels.map((item) => ({
              id: item.id,
              label: item.name,
            }))}
          />
        </FieldGroup>
        <div class={styles.row}>
          <Button
            icon={CloseIcon}
            onClick={() => props.close({ labelId: null })}
          >
            Quitar filtros
          </Button>
          <Button
            icon={CheckIcon}
            variant="primary"
            onClick={() => props.close({ labelId: labelId() })}
          >
            Aplicar
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
