import { useReview } from '@colaboradocs/review-ui';
import { Button, Sheet } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { Show } from 'solid-js';
import { labelGroups, labelItems } from '@/label/label.utils';
import { FieldGroup } from '@/shared/ui/FieldGroup/FieldGroup';
import PickRow from '@/shared/ui/FieldGroup/PickRow';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { TASK_STATUS_LABELS } from '@/task/task.constants';
import { statusItems } from '@/task/task.utils';
import { useTaskFiltersSheet } from './TaskFiltersSheet.hooks';
import styles from './TaskFiltersSheet.module.css';
import type { TaskFiltersSheetProps } from './TaskFiltersSheet.types';

/** Filtros de las tareas: documentos, etiqueta y estado, y cómo se agrupan. Cada uno se elige en una hoja aparte (con buscador si son muchas opciones). Resuelve con lo elegido, o sin resultado si se cierra sin aplicar. */
export default function TaskFiltersSheet(props: TaskFiltersSheetProps) {
  const review = useReview();
  const sheet = useTaskFiltersSheet(props);

  return (
    <Sheet
      open={props.open}
      subtitle="Tareas"
      title="Filtros"
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <FieldGroup title="Filtrar">
          <ItemSelectField
            label="Documentos"
            kicker="Tareas"
            placeholder="Todos"
            selection="multiple"
            items={sheet.documentItems()}
            value={sheet.documentIds()}
            onChange={sheet.setDocumentIds}
            sheet={{
              description:
                'Marca los documentos de los que quieres ver tareas.',
              searchLabel: 'Buscar documentos',
            }}
          />
          <Show when={props.labels.length > 0}>
            <ItemSelectField
              label="Etiqueta"
              kicker="Tareas"
              placeholder="Todas"
              selection="single"
              items={labelItems(props.labels)}
              groups={labelGroups(review.labels.groups())}
              value={
                sheet.labelId() === null ? [] : [sheet.labelId() as string]
              }
              onChange={sheet.setLabelId}
              sheet={{ noneLabel: 'Todas', searchLabel: 'Buscar etiquetas' }}
            />
          </Show>
          <ItemSelectField
            label="Estado"
            kicker="Tareas"
            placeholder="Todos"
            selection="single"
            items={statusItems()}
            value={sheet.status() === null ? [] : [sheet.status() as string]}
            onChange={sheet.setStatus}
            sheet={{ noneLabel: 'Todos' }}
          />
        </FieldGroup>
        <FieldGroup title="Orden">
          <ItemSelectField
            label="Agrupar"
            kicker="Tareas"
            placeholder="Por fecha"
            selection="single"
            items={[
              { id: 'date', title: 'Por fecha' },
              { id: 'status', title: 'Por estado' },
              ...(props.labels.length > 0
                ? [{ id: 'label', title: 'Por etiqueta' }]
                : []),
            ]}
            value={[sheet.grouping()]}
            onChange={sheet.setGrouping}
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
          <ItemSelectField
            label="Vista"
            kicker="Tareas"
            placeholder="Lista"
            selection="single"
            items={[
              { id: 'list', title: 'Lista' },
              { id: 'columns', title: 'Columnas' },
            ]}
            value={[sheet.layout()]}
            onChange={sheet.setLayout}
          />
        </FieldGroup>
        <div class={styles.row}>
          <Button icon={CloseIcon} onClick={sheet.clear}>
            Quitar filtros
          </Button>
          <Button icon={CheckIcon} variant="solid" onClick={sheet.apply}>
            Aplicar
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
