import type { DocumentListItem } from '@colaboradocs/review-core';
import { isIsoDate, kindLabel } from '@colaboradocs/review-core';
import type { FieldErrors } from '@/shared/form/form.types';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';

export function documentItems(documents: DocumentListItem[]): SelectItem[] {
  // El tipo («Acta», «Guía»…) va como etiqueta a la derecha: ayuda a distinguir títulos parecidos.
  return documents.map((item) => ({
    id: item.id,
    title: item.title,
    tag: kindLabel(item),
  }));
}

export type TaskField = 'title' | 'dueDate';

/**
 * Qué falta para poder guardar la tarea. El botón nunca se deshabilita: esto es lo que se le dice a quien
 * guarda, campo por campo. Solo el título es obligatorio; la fecha, si hay una, tiene que ser válida.
 */
export function taskFormErrors(form: {
  title: string;
  dueDate: string;
}): FieldErrors<TaskField> {
  return {
    ...(form.title.trim() === ''
      ? { title: 'Escribe el título de la tarea.' }
      : {}),
    ...(form.dueDate !== '' && !isIsoDate(form.dueDate)
      ? { dueDate: 'La fecha límite no es válida.' }
      : {}),
  };
}
