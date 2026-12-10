import type { DocumentKind } from '@colaboradocs/review-core';
import { BottomSheet, Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { Show } from 'solid-js';
import ChoiceRow from '@/shared/ui/ChoiceRow/ChoiceRow';
import { FieldGroup } from '@/shared/ui/FieldGroup/FieldGroup';
import { useFiltersSheet } from './FiltersSheet.hooks';
import styles from './FiltersSheet.module.css';
import type { FiltersSheetProps } from './FiltersSheet.types';

/** Filtros de la lista de documentos: tipo y etiqueta. Resuelve con lo elegido, o sin resultado si se cierra sin aplicar. */
export default function FiltersSheet(props: FiltersSheetProps) {
  const sheet = useFiltersSheet(props);

  return (
    <BottomSheet
      open={props.open}
      kicker="Documentos"
      title="Filtros"
      compact
      tall
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup title="Filtrar">
          <ChoiceRow
            label="Tipo"
            kicker="Documentos"
            noneLabel="Todos"
            value={sheet.kind()}
            onChange={(selected) =>
              sheet.setKind(selected as DocumentKind | null)
            }
            options={props.kinds.map((entry) => ({
              id: entry.kind,
              label: entry.title,
              hint: String(entry.count),
            }))}
          />
          <Show when={props.labels.length > 0}>
            <ChoiceRow
              label="Etiqueta"
              kicker="Documentos"
              noneLabel="Todas"
              placeholder="Buscar etiquetas"
              value={sheet.labelId()}
              onChange={sheet.setLabelId}
              options={props.labels.map((item) => ({
                id: item.id,
                label: item.name,
              }))}
            />
          </Show>
        </FieldGroup>
        <div class={styles.row}>
          <Button icon={CloseIcon} onClick={sheet.clear}>
            Quitar filtros
          </Button>
          <Button icon={CheckIcon} variant="primary" onClick={sheet.apply}>
            Aplicar
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
