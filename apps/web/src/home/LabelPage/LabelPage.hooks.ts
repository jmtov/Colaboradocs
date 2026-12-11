import type { Task } from '@colaboradocs/review-core';
import { ApiRequestError, useReview } from '@colaboradocs/review-ui';
import {
  createEffect,
  createMemo,
  createResource,
  on,
  onMount,
} from 'solid-js';
import { useLabelActions } from '@/label/hooks/useLabelActions.hooks';
import { useTaskActions } from '@/task/hooks/TaskActions.hooks';

/**
 * La página de una etiqueta: su descripción, quién tiene qué rol y lo que lleva (documentos, presentaciones y
 * tareas, con las mismas tarjetas de la home, filtradas por la etiqueta). Qué puede cambiar quien mira lo dice
 * el servidor (`canEdit`, `canAssign`) y lo aplica el formulario de la etiqueta.
 */
export function useLabelPage(id: () => string) {
  const review = useReview();
  const labelActions = useLabelActions();
  const taskActions = useTaskActions();

  const [detail, { refetch }] = createResource(id, (labelId) =>
    review.labels.fetchDetail(labelId),
  );
  const [decks, { refetch: refetchDecks }] = createResource(() =>
    review.fetchDecks().catch(() => []),
  );

  onMount(() => {
    void review.labels.load();
    void review.tasks.loadTeam();
    void review.tasks.loadPeople();
  });
  // Un cambio del catálogo (renombrar, borrar, la descripción) puede tocar esta página.
  createEffect(
    on(
      review.labels.revision,
      () => {
        void refetch();
        void refetchDecks();
      },
      { defer: true },
    ),
  );

  const withLabel = <T extends { labels: { id: string }[] }>(items: T[]) =>
    items.filter((item) => item.labels.some((label) => label.id === id()));

  const notFound = () => {
    const error: unknown = detail.error;
    return error instanceof ApiRequestError && error.code === 'not_found';
  };
  // Un recurso con error lanza al leerlo: todo lo que lo lea pasa por aquí.
  const loaded = () => (detail.error ? undefined : detail());

  const documents = createMemo(() => withLabel(review.documents() ?? []));
  const decksWith = createMemo(() => withLabel(decks() ?? []));
  const tasks = createMemo<Task[]>(() =>
    withLabel(review.tasks.teamTasks() ?? []),
  );

  /** Las personas de la etiqueta, una vez cada una, con sus roles (en el orden del catálogo de roles). */
  const people = createMemo(() => {
    const assignments = loaded()?.assignments ?? [];
    const found = new Map<
      string,
      { id: string; name: string; avatarAt: string | null; roles: string[] }
    >();
    for (const role of review.labels.roles()) {
      for (const assignment of assignments) {
        if (assignment.roleId !== role.id) continue;
        const { person } = assignment;
        const entry = found.get(person.id) ?? { ...person, roles: [] };
        entry.roles.push(role.name);
        found.set(person.id, entry);
      }
    }
    return [...found.values()];
  });

  return {
    detail: loaded,
    notFound,
    failed: () => detail.error !== undefined && !notFound(),
    documents,
    decks: decksWith,
    refetchDecks: () => void refetchDecks(),
    tasks,
    people,
    /** El grupo de la etiqueta («Ciclo», «Eje»), que rotula el encabezado. */
    groupName: () => {
      const groupId = loaded()?.groupId;
      return review.labels.groups().find((group) => group.id === groupId)?.name;
    },
    /** Tocar una persona: su tarjeta, con el municipio si está en la lista de personas. */
    openPerson: (person: {
      id: string;
      name: string;
      avatarAt: string | null;
    }) =>
      taskActions.openPerson({
        ...person,
        municipality:
          review.tasks.people().find((item) => item.id === person.id)
            ?.municipality ?? null,
      }),
    isAdmin: taskActions.isAdmin,
    taskActions,
    avatarUrl: (id: string, avatarAt: string | null) =>
      review.peopleAvatars.urlFor(id, avatarAt),
    /** La imagen de quien tiene la tarea (la pide la primera vez que se lee). */
    taskAvatar: (task: Task) =>
      review.peopleAvatars.urlFor(task.assigneeId, task.assigneeAvatarAt),
    /** Quien puede cambiar algo de la etiqueta ve el botón «Editar». */
    canEdit: () => {
      const current = loaded();
      return current !== undefined && (current.canEdit || current.canAssign);
    },
    edit: async () => {
      if (await labelActions.editLabel(id())) await refetch();
    },
  };
}
