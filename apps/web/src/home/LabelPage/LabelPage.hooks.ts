import { sortDocuments, type Task } from '@colaboradocs/review-core';
import { ApiRequestError, useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import {
  createEffect,
  createMemo,
  createResource,
  on,
  onMount,
} from 'solid-js';
import DeckFormSheet from '@/deck/components/DeckFormSheet/DeckFormSheet';
import DocumentFormSheet from '@/document/components/DocumentFormSheet/DocumentFormSheet';
import UploadSheet from '@/document/components/UploadSheet/UploadSheet';
import EventFormSheet from '@/event/components/EventFormSheet/EventFormSheet';
import { useLabelActions } from '@/label/hooks/useLabelActions.hooks';
import { eventPath, LABELS_PATH, navigate } from '@/shared/router/router';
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
  const overlay = useOverlay();

  const [detail, { refetch }] = createResource(id, (labelId) =>
    review.labels.fetchDetail(labelId),
  );
  const [decks, { refetch: refetchDecks }] = createResource(() =>
    review.fetchDecks().catch(() => []),
  );

  // Los que quien mira puede ver: todos para admins; el resto, los que marca.
  const [events] = createResource(() => review.events.list().catch(() => []));

  onMount(() => {
    void review.labels.load();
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

  // En el mismo orden que la home.
  const documents = createMemo(() =>
    sortDocuments(withLabel(review.documents() ?? [])),
  );
  const decksWith = createMemo(() => withLabel(decks() ?? []));
  const eventsWith = createMemo(() => withLabel(events() ?? []));
  // Las tareas de la etiqueta, en el orden que se le dio a su lista (el servidor las ordena).
  createEffect(() => void review.tasks.loadForLabel(id()));
  const tasks = createMemo<Task[]>(() => review.tasks.labelTasks() ?? []);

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
    events: eventsWith,
    /** Un evento nuevo con esta etiqueta (admins). */
    newEvent: async () => {
      const created = await overlay.sheet(EventFormSheet, { labelId: id() });
      if (created) navigate(eventPath(created));
    },
    retry: () => void refetch(),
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
    /** ¿Cuida esta etiqueta (o es admin)? Puede cambiar el lugar de sus tareas desde el menú de cada una. */
    canPrioritize: () => taskActions.managesLabel(id()),
    /** Una presentación nueva con esta etiqueta: admins y quien tiene `label:content` aquí. */
    canCreateDeck: () =>
      taskActions.isAdmin() || loaded()?.canManageContent === true,
    newDeck: () => void overlay.sheet(DeckFormSheet, { labelId: id() }),
    /** Quien tiene `label:content` aquí crea el documento ya con la etiqueta (la lleva al publicarlo). */
    canCreateDocument: () => loaded()?.canManageContent === true,
    /** Un documento nuevo: es un borrador hasta que se publica. Un admin sube archivos; el resto, desde cero. */
    newDocument: () =>
      void (taskActions.isAdmin()
        ? overlay.sheet(UploadSheet, { target: {} })
        : overlay.sheet(DocumentFormSheet, {
            labelId: loaded()?.canManageContent ? id() : undefined,
          })),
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
    /** Eliminar la etiqueta es de quien administra etiquetas. */
    canRemove: () => labelActions.canManage(),
    remove: async () => {
      if (await labelActions.removeLabel(id())) navigate(LABELS_PATH);
    },
  };
}
