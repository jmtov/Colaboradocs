import { TASK_STATUSES } from '@colaboradocs/review-core';
import { BottomSheet, Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { Show } from 'solid-js';
import ChoiceRow from '@/shared/ui/ChoiceRow/ChoiceRow';
import { FieldGroup } from '@/shared/ui/FieldGroup/FieldGroup';
import PickRow from '@/shared/ui/FieldGroup/PickRow';
import { TASK_STATUS_LABELS } from '@/task/task.constants';
import { useTaskFiltersSheet } from './TaskFiltersSheet.hooks';
import styles from './TaskFiltersSheet.module.css';
import type { TaskFiltersSheetProps } from './TaskFiltersSheet.types';

/** Filtros de las tareas: documentos, etiqueta y estado, y cómo se agrupan. Cada uno se elige en una hoja aparte (con buscador si son muchas opciones). Resuelve con lo elegido, o sin resultado si se cierra sin aplicar. */
export default function TaskFiltersSheet(props: TaskFiltersSheetProps) {
  const sheet = useTaskFiltersSheet(props);

  return (
    <BottomSheet
      open={props.open}
      kicker="Tareas"
      title="Filtros"
      compact
      tall
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup title="Filtrar">
          <PickRow
            label="Documentos"
            value={sheet.summary()}
            empty={sheet.documentCount() === 0}
            onPick={() => void sheet.pickDocuments()}
          />
          <Show when={props.labels.length > 0}>
            <ChoiceRow
              label="Etiqueta"
              kicker="Tareas"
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
          <ChoiceRow
            label="Estado"
            kicker="Tareas"
            noneLabel="Todos"
            value={sheet.status()}
            onChange={sheet.setStatus}
            options={TASK_STATUSES.map((value) => ({
              id: value,
              label: TASK_STATUS_LABELS[value],
            }))}
          />
        </FieldGroup>
        <FieldGroup title="Orden">
          <ChoiceRow
            label="Agrupar"
            kicker="Tareas"
            value={sheet.grouping()}
            onChange={sheet.setGrouping}
            options={[
              { id: 'date', label: 'Por fecha' },
              { id: 'status', label: 'Por estado' },
              ...(props.labels.length > 0
                ? [{ id: 'label', label: 'Por etiqueta' }]
                : []),
            ]}
          />
          <Show when={sheet.grouping() === 'status'}>
            <PickRow
              label="Orden de las columnas"
              value={sheet
                .statusOrder()
                .map((item) => TASK_STATUS_LABELS[item])
                .join(' → ')}
              onPick={() => void sheet.pickOrder()}
            />
          </Show>
          <ChoiceRow
            label="Vista"
            kicker="Tareas"
            value={sheet.layout()}
            onChange={sheet.setLayout}
            options={[
              { id: 'list', label: 'Lista' },
              { id: 'columns', label: 'Columnas' },
            ]}
          />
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
