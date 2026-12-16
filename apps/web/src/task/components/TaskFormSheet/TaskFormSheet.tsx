import type { NewTask, TaskPatch } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import type { SaveOutcome } from '@/shared/form/form.types';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import TaskForm from '../TaskForm/TaskForm';
import type { TaskFormProps } from '../TaskForm/TaskForm.types';

type Props = SheetLayerProps<true> &
  Omit<TaskFormProps, 'onSubmit' | 'onSaved' | 'onCancel'> & {
    /** Guarda lo que armó el formulario; la hoja no se cierra hasta que dice que se guardó. */
    onSave: (value: NewTask | TaskPatch) => Promise<SaveOutcome>;
  };

/** El formulario de la tarea en una hoja inferior. Resuelve con `true` si se guardó; sin resultado si se cierra sin guardar. */
export default function TaskFormSheet(props: Props) {
  return (
    <FormSheet
      open={props.open}
      kicker="Tareas"
      title={props.task ? 'Editar la tarea' : 'Nueva tarea'}
      onClose={props.onClose}
      fullScreen
    >
      <TaskForm
        task={props.task}
        documents={props.documents}
        people={props.people}
        canSetStatus={props.canSetStatus}
        meId={props.meId}
        today={props.today}
        documentId={props.documentId}
        documentLocked={props.documentLocked}
        labelIds={props.labelIds}
        onSubmit={props.onSave}
        onSaved={() => props.close(true)}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
