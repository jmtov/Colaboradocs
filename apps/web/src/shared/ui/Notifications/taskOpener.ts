import type { Task } from '@colaboradocs/review-core';

/** Devuelve cómo abrir el detalle de una tarea; se llama al montar la hoja (puede usar contexto). */
type UseTaskOpener = () => (task: Task) => void;

let useOpener: UseTaskOpener = () => () => {};

/** El detalle de una tarea es de `task/`, que `shared/` no importa: la app lo entrega al arrancar. */
export function registerTaskOpener(hook: UseTaskOpener) {
  useOpener = hook;
}

export function useTaskOpener() {
  return useOpener();
}
