/** Cómo se cambia el lugar de una tarea en su lista: al principio, un lugar arriba, un lugar abajo o al final. */
export type PriorityMove = 'top' | 'up' | 'down' | 'bottom';

/** Las tareas de `group` que están en `order`, en el orden de `order`. */
function inOrder(order: readonly string[], group: readonly string[]) {
  return order.filter((id) => group.includes(id));
}

/** ¿Tiene lugar arriba / abajo dentro de su grupo (la columna o sección donde se ve)? */
export function priorityRoom(
  order: readonly string[],
  group: readonly string[],
  id: string,
): { up: boolean; down: boolean } {
  const members = inOrder(order, group);
  const index = members.indexOf(id);
  return { up: index > 0, down: index >= 0 && index < members.length - 1 };
}

/**
 * El orden completo de la lista tras mover `id` dentro de su grupo (lo que se ve junto: una columna, una sección):
 * las demás tareas del grupo se corren y las de fuera del grupo no se mueven de su lugar. `null` si no cambia nada.
 */
export function movedOrder(
  order: readonly string[],
  group: readonly string[],
  id: string,
  move: PriorityMove,
): string[] | null {
  const members = inOrder(order, group);
  const index = members.indexOf(id);
  if (index < 0) return null;
  const next = members.filter((item) => item !== id);
  const target = {
    top: 0,
    up: Math.max(index - 1, 0),
    down: Math.min(index + 1, members.length - 1),
    bottom: members.length - 1,
  }[move];
  next.splice(target, 0, id);
  if (next.every((item, position) => item === members[position])) return null;
  // Los lugares que ocupaban los del grupo se vuelven a llenar, ya en el orden nuevo.
  let cursor = 0;
  return order.map((item) =>
    members.includes(item) ? next[cursor++] : item,
  ) as string[];
}
