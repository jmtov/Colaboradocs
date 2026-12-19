import {
  groupTasks,
  groupTasksByLabel,
  groupTasksByStatus,
  matchesQuery,
  type Task,
  type TaskStatus,
} from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { createEffect, createMemo, createSignal, onMount } from 'solid-js';
import { useTaskActions } from '@/task/hooks/TaskActions.hooks';
import { TASK_STATUS_LABELS } from '@/task/task.constants';
import {
  movedOrder,
  type PriorityMove,
  priorityRoom,
} from '@/task/task.order.utils';
import TaskFiltersSheet from './components/TaskFiltersSheet/TaskFiltersSheet';
import type { TaskGrouping, TaskLayout, TaskScope } from './TasksTab.types';
import {
  DEFAULT_STATUS_ORDER,
  GROUP_TITLES,
  NO_LABEL_TITLE,
  STATUS_GROUP_TITLES,
} from './tasks.utils';

/** Un grupo de la lista, ya con su título: el tab dibuja lo mismo agrupe por fecha o por estado. */
type Section = { key: string; title: string; tasks: Task[] };

/**
 * Estado y acciones del tab de tareas. Con `pinnedLabelId` es la lista de una etiqueta (la página de la etiqueta
 * las pide y las deja en el store, ya en el orden de su lista): sin filtro ni agrupación por etiqueta y con la tarea
 * nueva partiendo de ella.
 */
export function useTasksTab(
  scope: () => TaskScope,
  pinnedLabelId?: () => string | undefined,
  /** Quien mira cuida esta etiqueta: puede cambiar el lugar de sus tareas. */
  canPrioritize?: () => boolean,
  /** Con un documento fijo es la lista de sus tareas (sin filtro por documento; la tarea nueva parte de él). */
  pinnedDocumentId?: () => string | undefined,
) {
  const review = useReview();
  const overlay = useOverlay();
  const [query, setQuery] = createSignal('');
  const [documentIds, setDocumentIds] = createSignal<string[]>([]);
  const [labelId, setLabelId] = createSignal<string | null>(null);
  const [status, setStatus] = createSignal<TaskStatus | null>(null);
  const [grouping, setGrouping] = createSignal<TaskGrouping>('status');
  const [layout, setLayout] = createSignal<TaskLayout>('columns');
  const [statusOrder, setStatusOrder] =
    createSignal<TaskStatus[]>(DEFAULT_STATUS_ORDER);

  const actions = useTaskActions();
  const isAdmin = actions.isAdmin;
  const today = actions.today;

  // Una vez al entrar: las tareas, las etiquetas, los documentos (para el filtro y el selector)
  // y, si eres admin, las personas a quienes asignar.
  onMount(() => {
    const documentId = pinnedDocumentId?.();
    if (documentId) void review.tasks.loadForDocument(documentId);
    else if (!pinnedLabelId?.()) void review.tasks.load();
    void review.labels.load();
    void review.loadDocuments();
    if (isAdmin()) void review.tasks.loadPeople();
  });

  /** Las tareas de lo que se mira: las mías o las de todo el equipo. */
  const source = () => {
    if (pinnedDocumentId?.()) return review.tasks.documentTasks();
    if (pinnedLabelId?.()) return review.tasks.labelTasks();
    return scope() === 'team' ? review.tasks.teamTasks() : review.tasks.tasks();
  };

  const visible = createMemo(() => {
    const chosen = documentIds();
    const chosenLabel = labelId();
    const chosenStatus = status();
    return (source() ?? []).filter(
      (task) =>
        (chosen.length === 0 ||
          (task.documentId !== null && chosen.includes(task.documentId))) &&
        (chosenLabel === null ||
          task.labels.some((label) => label.id === chosenLabel)) &&
        (chosenStatus === null || task.status === chosenStatus) &&
        matchesQuery(query(), [
          task.title,
          task.documentTitle,
          ...task.labels.map((label) => label.name),
        ]),
    );
  });
  const sections = createMemo((): Section[] => {
    // Las columnas se ven aunque no tengan tareas; la lista solo muestra lo que hay.
    const keepEmpty = layout() === 'columns';
    if (grouping() === 'label') {
      return groupTasksByLabel(visible(), review.labels.labels(), {
        keepEmpty,
      }).map((group) => ({
        key: group.label?.id ?? 'no-label',
        title: group.label?.name ?? NO_LABEL_TITLE,
        tasks: group.tasks,
      }));
    }
    if (grouping() === 'status') {
      return groupTasksByStatus(visible(), {
        keepEmpty,
        order: statusOrder(),
      }).map((group) => ({
        key: group.status,
        title: STATUS_GROUP_TITLES[group.status],
        tasks: group.tasks,
      }));
    }
    return groupTasks(visible(), today(), { keepEmpty }).map((group) => ({
      key: group.key,
      title: GROUP_TITLES[group.key],
      tasks: group.tasks,
    }));
  });
  /** Los documentos que tienen tareas en lo que se mira, con cuántas, para el filtro. */
  const filterOptions = createMemo(() => {
    const seen = new Map<string, { title: string; count: number }>();
    for (const task of source() ?? []) {
      if (!task.documentId) continue;
      const entry = seen.get(task.documentId);
      if (entry) entry.count += 1;
      else
        seen.set(task.documentId, {
          title: task.documentTitle ?? task.documentId,
          count: 1,
        });
    }
    return [...seen].map(([id, { title, count }]) => ({ id, title, count }));
  });
  // Si un documento elegido ya no tiene tareas (se borró la última), se suelta de la selección.
  createEffect(() => {
    const available = new Set(filterOptions().map((option) => option.id));
    const chosen = documentIds();
    if (chosen.some((id) => !available.has(id))) {
      setDocumentIds(chosen.filter((id) => available.has(id)));
    }
  });

  /** Los ids de las tareas pendientes de la etiqueta, en el orden de su lista (las hechas van siempre al fondo). */
  const pendingOrder = () =>
    (review.tasks.labelTasks() ?? [])
      .filter((task) => task.status !== 'done')
      .map((task) => task.id);

  /** La sección «Prioridad» del menú de una tarea: se mueve dentro de su columna o sección, que es lo que se ve junto. */
  function priorityOf(task: Task, sectionTasks: Task[]) {
    const labelId = pinnedLabelId?.();
    if (!labelId || !canPrioritize?.() || task.status === 'done') {
      return undefined;
    }
    const group = sectionTasks.map((item) => item.id);
    const room = priorityRoom(pendingOrder(), group, task.id);
    return {
      ...room,
      onMove: (move: PriorityMove) => {
        const next = movedOrder(pendingOrder(), group, task.id, move);
        if (next) actions.reorder(labelId, next);
      },
    };
  }

  /** Lo filtrado ahora, para el botón que lo quita («Acta de la reunión · En curso»). */
  function activeLabel(): string | null {
    const chosen = documentIds();
    const parts: string[] = [];
    if (chosen.length > 1) parts.push(`${chosen.length} documentos`);
    else if (chosen.length === 1) {
      parts.push(
        filterOptions().find((item) => item.id === chosen[0])?.title ??
          '1 documento',
      );
    }
    const chosenLabel = review.labels
      .labels()
      .find((item) => item.id === labelId());
    if (chosenLabel) parts.push(chosenLabel.name);
    const chosenStatus = status();
    if (chosenStatus) parts.push(TASK_STATUS_LABELS[chosenStatus]);
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  return {
    pinned: () =>
      pinnedLabelId?.() !== undefined || pinnedDocumentId?.() !== undefined,
    pinnedKind: (): 'label' | 'document' | null => {
      if (pinnedDocumentId?.() !== undefined) return 'document';
      return pinnedLabelId?.() !== undefined ? 'label' : null;
    },
    status: () => {
      if (source() !== null) return 'ready';
      // La lista de un documento se queda vacía si falla: nunca queda en «error».
      if (pinnedDocumentId?.() !== undefined) return 'loading';
      const failed =
        scope() === 'team' ? review.tasks.teamFailed() : review.tasks.failed();
      return failed ? 'error' : 'loading';
    },
    scope,
    sections,
    layout,
    grouping,
    today,
    hasAny: () => (source() ?? []).length > 0,
    query,
    setQuery,
    visibleCount: () => visible().length,
    totalCount: () => (source() ?? []).length,
    activeLabel,
    openFilters: async () => {
      const result = await overlay.sheet(TaskFiltersSheet, {
        current: {
          documentIds: documentIds(),
          labelId: labelId(),
          status: status(),
          grouping: grouping(),
          layout: layout(),
          statusOrder: statusOrder(),
        },
        // Con el documento fijo no se filtra por documento.
        documents: pinnedDocumentId?.() ? [] : filterOptions(),
        // Con la etiqueta fija no se filtra ni se agrupa por etiqueta.
        labels: pinnedLabelId?.() ? [] : review.labels.labels(),
      });
      if (result) {
        setDocumentIds(result.documentIds);
        setLabelId(result.labelId);
        setStatus(result.status);
        setGrouping(result.grouping);
        setLayout(result.layout);
        setStatusOrder(result.statusOrder);
      }
    },
    clearFilter: () => {
      setQuery('');
      setDocumentIds([]);
      setLabelId(null);
      setStatus(null);
    },
    // Con un solo documento elegido, la tarea nueva parte de él.
    startNew: () =>
      actions.create({
        documentId:
          pinnedDocumentId?.() ??
          (documentIds().length === 1 ? documentIds()[0] : undefined),
        labelIds: pinnedLabelId?.() ? [pinnedLabelId() as string] : undefined,
      }),
    canChange: actions.canChange,
    canToggle: actions.canToggle,
    canRemove: actions.canRemove,
    canAssignMe: actions.canAssignMe,
    canReassign: actions.canReassign,
    assignMe: actions.assignMe,
    block: actions.block,
    priorityOf,
    reassign: actions.reassign,
    edit: actions.edit,
    open: actions.open,
    openAssignee: actions.openAssignee,
    /** La imagen de quien tiene la tarea (la pide la primera vez que se lee). */
    avatarOf: (task: Task) =>
      review.peopleAvatars.urlFor(task.assigneeId, task.assigneeAvatarAt),
    toggle: actions.toggle,
    setStatusOf: actions.setStatus,
    remove: actions.remove,
    retry: () => {
      const pinned = pinnedLabelId?.();
      const pinnedDocument = pinnedDocumentId?.();
      if (pinnedDocument) void review.tasks.loadForDocument(pinnedDocument);
      else if (pinned) void review.tasks.loadForLabel(pinned);
      else
        void (scope() === 'team'
          ? review.tasks.loadTeam()
          : review.tasks.load());
    },
  };
}
