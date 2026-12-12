import type { TaskStatus } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Button, Sheet } from '@enrique/ui';
import ArrowDownIcon from 'lucide-solid/icons/arrow-down';
import ArrowUpIcon from 'lucide-solid/icons/arrow-up';
import CheckIcon from 'lucide-solid/icons/check';
import { For } from 'solid-js';
import { TASK_STATUS_LABELS } from '@/task/task.constants';
import { useColumnOrderSheet } from './ColumnOrderSheet.hooks';
import styles from './ColumnOrderSheet.module.css';

export type ColumnOrderSheetProps = SheetLayerProps<TaskStatus[]> & {
  /** El orden de ahora, de izquierda a derecha. */
  order: TaskStatus[];
};

/** Cambiar el orden de los grupos por estado (las columnas del tablero): subir o bajar cada uno. */
export default function ColumnOrderSheet(props: ColumnOrderSheetProps) {
  const sheet = useColumnOrderSheet(props);

  return (
    <Sheet
      open={props.open}
      subtitle="Tareas"
      title="Orden de las columnas"
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <ol class={styles.list}>
          <For each={sheet.order()}>
            {(status, index) => (
              <li class={styles.item}>
                <span class={styles.label}>{TASK_STATUS_LABELS[status]}</span>
                <Button
                  icon={ArrowUpIcon}
                  label={`Subir «${TASK_STATUS_LABELS[status]}»`}
                  disabled={index() === 0}
                  onClick={() => sheet.move(index(), -1)}
                />
                <Button
                  icon={ArrowDownIcon}
                  label={`Bajar «${TASK_STATUS_LABELS[status]}»`}
                  disabled={index() === sheet.order().length - 1}
                  onClick={() => sheet.move(index(), 1)}
                />
              </li>
            )}
          </For>
        </ol>
        <div class={styles.row}>
          <Button icon={CheckIcon} variant="solid" onClick={sheet.apply}>
            Listo
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
