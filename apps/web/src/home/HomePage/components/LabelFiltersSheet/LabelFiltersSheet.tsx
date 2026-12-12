import { useReview } from '@colaboradocs/review-ui';
import { Button, Sheet } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal } from 'solid-js';
import { labelGroups, labelItems } from '@/label/label.utils';
import { FieldGroup } from '@/shared/ui/FieldGroup/FieldGroup';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import styles from './LabelFiltersSheet.module.css';
import type { LabelFiltersSheetProps } from './LabelFiltersSheet.types';

/** Filtrar una lista que solo se filtra por etiqueta (las presentaciones). Resuelve con lo elegido, o sin resultado si se cierra sin aplicar. */
export default function LabelFiltersSheet(props: LabelFiltersSheetProps) {
  const review = useReview();
  const [labelId, setLabelId] = createSignal(props.labelId);

  return (
    <Sheet
      open={props.open}
      subtitle={props.kicker}
      title="Filtros"
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <FieldGroup title="Filtrar">
          <ItemSelectField
            label="Etiqueta"
            kicker={props.kicker}
            placeholder="Todas"
            selection="single"
            items={labelItems(props.labels)}
            groups={labelGroups(review.labels.groups())}
            value={labelId() === null ? [] : [labelId() as string]}
            onChange={(ids) => setLabelId(ids[0] ?? null)}
            sheet={{ noneLabel: 'Todas', searchLabel: 'Buscar etiquetas' }}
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
            variant="solid"
            onClick={() => props.close({ labelId: labelId() })}
          >
            Aplicar
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
