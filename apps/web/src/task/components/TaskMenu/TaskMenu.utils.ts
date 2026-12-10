import type { TaskStatus } from '@colaboradocs/review-core';

/** Cambiar el estado desde el menú vale para cualquier tarea con estado: por hacer, en curso o hecha. */
export function canSetStatusFrom(status: TaskStatus | undefined): boolean {
  return status !== undefined;
}
