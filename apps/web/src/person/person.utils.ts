import type {
  ReviewerLabel,
  Task,
  TaskPerson,
} from '@colaboradocs/review-core';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';
import type { AvatarOf } from './person.hooks';

/** Las personas a quien asignar, con su municipio como etiqueta; «Yo» es quien mira. Quien ya la tiene sale aunque no esté en la lista. */
export function personItems(
  people: TaskPerson[],
  meId: string,
  task: Task | undefined,
  avatarOf?: AvatarOf,
): SelectItem[] {
  const items: SelectItem[] = people.map((person) => ({
    id: person.id,
    title: person.id === meId ? 'Yo' : person.name,
    description: person.municipality ?? undefined,
    leading: avatarOf?.(person.id, person.name, person.avatarAt),
  }));
  if (task?.assigneeId && !items.some((item) => item.id === task.assigneeId)) {
    items.push({
      id: task.assigneeId,
      title: task.assigneeName ?? 'Otra persona',
      leading: avatarOf?.(
        task.assigneeId,
        task.assigneeName ?? '',
        task.assigneeAvatarAt,
      ),
    });
  }
  return items;
}

/**
 * Las personas del espacio por nombre (el que guardan los documentos), con su municipio como etiqueta. `extra` son
 * nombres que ya estaban escritos aunque no estén registrados (se conservan y se pueden quitar); `mentioned`, los que
 * el texto del documento menciona (se marcan «En el documento»).
 */
export function namedPersonItems(
  people: (ReviewerLabel & { id?: string })[],
  options: {
    extra?: string[];
    mentioned?: string[];
    avatarOf?: AvatarOf;
  } = {},
): SelectItem[] {
  const extra: ReviewerLabel[] = (options.extra ?? [])
    .filter((name) => !people.some((person) => person.name === name))
    .map((name) => ({ name, municipality: null }));
  return [...extra, ...people].map((person) => ({
    id: person.name,
    title: person.name,
    description:
      [
        person.municipality,
        options.mentioned?.includes(person.name) ? 'En el documento' : null,
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
    leading: options.avatarOf?.(
      (person as { id?: string }).id,
      person.name,
      person.avatarAt,
    ),
  }));
}
