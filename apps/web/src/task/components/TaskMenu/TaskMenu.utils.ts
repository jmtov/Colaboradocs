import type { TaskStatus } from '@colaboradocs/review-core';

/** Por hacer pasa a en curso y en curso vuelve a por hacer; una hecha se reabre con la marca de la fila. */
export function canSetStatusFrom(status: TaskStatus | undefined): boolean {
  return status === 'todo' || status === 'doing';
}
