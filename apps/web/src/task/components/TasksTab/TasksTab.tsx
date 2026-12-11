import { Button } from '@colaboradocs/review-ui';
import PlusIcon from 'lucide-solid/icons/plus';
import RefreshIcon from 'lucide-solid/icons/rotate-cw';
import {
  createComputed,
  createSignal,
  For,
  Match,
  Show,
  Switch,
} from 'solid-js';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import TabContent from '@/shared/ui/TabContent/TabContent';
import TaskRow from '@/task/components/TaskRow/TaskRow';
import TasksScopeTabs from '../TasksScopeTabs/TasksScopeTabs';
import TasksSkeleton from './components/TasksSkeleton/TasksSkeleton';
import { SCOPE_ORDER } from './TasksTab.constants';
import { useTasksTab } from './TasksTab.hooks';
import styles from './TasksTab.module.css';
import type { TaskScope } from './TasksTab.types';

/** El tab «Tareas»: las tuyas o las de todo el equipo, con filtros por documento, etiqueta y estado. */
type Props = {
  /** De quién son las tareas que se muestran: la sección que está en pantalla (puede ir un paso por detrás de la URL mientras anima). */
  scope: TaskScope;
  /** Con esto es la lista de una etiqueta (sin las subpestañas Mías / Equipo, ni filtro por etiqueta). */
  labelId?: string;
  /** Con una etiqueta fija: quien mira puede cambiar el lugar de sus tareas (sección «Prioridad» del menú de cada una). */
  canPrioritize?: boolean;
  /** Con esto es la lista de las tareas de un documento (sin subpestañas ni filtro por documento). */
  documentId?: string;
};

/** Qué decir cuando no hay ninguna tarea que mostrar. */
function emptyMessage(page: {
  pinnedKind(): 'label' | 'document' | null;
  scope(): TaskScope;
}): string {
  if (page.pinnedKind() === 'document') {
    return 'Este documento no tiene tareas. Crea una con «Nueva tarea».';
  }
  if (page.pinnedKind() === 'label') {
    return 'Esta etiqueta no tiene tareas. Crea una con «Nueva tarea».';
  }
  if (page.scope() === 'team') return 'El equipo no tiene tareas.';
  return 'No tienes tareas. Crea una con «Nueva tarea».';
}

export default function TasksTab(props: Props) {
  // La lista va un paso por detrás de la URL mientras anima; la barra y los filtros no se remontan.
  const [shown, setShown] = createSignal(props.scope);
  const page = useTasksTab(
    shown,
    () => props.labelId,
    () => props.canPrioritize === true,
    () => props.documentId,
  );

  return (
    <div class={styles.content}>
      {/* Mías y Equipo van dentro del tab: al cambiar de tab se deslizan con la lista, sin aparecer solas en el marco. */}
      <Show when={!page.pinned()}>
        <div class={styles.bleed}>
          <TasksScopeTabs />
        </div>
      </Show>
      <ListFilter
        summary={
          page.visibleCount() === page.totalCount()
            ? null
            : `${page.visibleCount()} de ${page.totalCount()}`
        }
        placeholder="Buscar tareas"
        query={page.query()}
        onQuery={page.setQuery}
        canFilter
        onOpenFilters={() => void page.openFilters()}
        activeLabel={page.activeLabel()}
        onClear={() => page.clearFilter()}
      >
        <Button
          icon={PlusIcon}
          variant="primary"
          aria-label="Nueva tarea"
          onClick={page.startNew}
        >
          <span class={styles.wide}>Nueva tarea</span>
        </Button>
      </ListFilter>
      <TabContent current={props.scope} order={SCOPE_ORDER}>
        {(scope) => {
          createComputed(() => setShown(scope()));
          return (
            <Switch>
              <Match when={page.status() === 'loading'}>
                <TasksSkeleton />
              </Match>
              <Match when={page.status() === 'error'}>
                <div class={styles.empty}>
                  <p>No se pudieron cargar las tareas.</p>
                  <Button icon={RefreshIcon} onClick={page.retry}>
                    Reintentar
                  </Button>
                </div>
              </Match>
              <Match when={page.sections().length === 0 || !page.hasAny()}>
                <p class={styles.empty}>
                  <Show when={page.hasAny()} fallback={emptyMessage(page)}>
                    Ninguna tarea coincide.{' '}
                    <button
                      type="button"
                      class={styles.clearFilter}
                      onClick={page.clearFilter}
                    >
                      Quitar el filtro
                    </button>
                  </Show>
                </p>
              </Match>
              <Match when={true}>
                <div class={styles.sections} data-layout={page.layout()}>
                  <For each={page.sections()}>
                    {(section) => (
                      <section class={styles.group}>
                        <h2 class={styles.groupTitle}>
                          {section.title}
                          <span class={styles.count}>
                            {section.tasks.length}
                          </span>
                        </h2>
                        <Show when={section.tasks.length === 0}>
                          <p class={styles.emptyColumn}>Sin tareas</p>
                        </Show>
                        <ul class={styles.list}>
                          <For each={section.tasks}>
                            {(task) => (
                              <TaskRow
                                task={task}
                                today={page.today()}
                                assignee={
                                  page.scope() === 'team'
                                    ? (task.assigneeName ?? 'Sin asignar')
                                    : undefined
                                }
                                canToggle={page.canToggle(task)}
                                hideCheck={
                                  page.layout() === 'columns' &&
                                  page.grouping() === 'status'
                                }
                                onOpen={() => page.open(task)}
                                assigneeAvatar={page.avatarOf(task)}
                                onOpenAssignee={
                                  task.assigneeId
                                    ? () => page.openAssignee(task)
                                    : undefined
                                }
                                onEdit={
                                  page.canChange(task)
                                    ? () => page.edit(task)
                                    : undefined
                                }
                                onToggle={(done) => page.toggle(task, done)}
                                onBlock={
                                  page.canToggle(task)
                                    ? () => page.block(task)
                                    : undefined
                                }
                                onSetStatus={
                                  page.canToggle(task)
                                    ? (status) => page.setStatusOf(task, status)
                                    : undefined
                                }
                                onAssignMe={
                                  page.canAssignMe(task)
                                    ? () => page.assignMe(task)
                                    : undefined
                                }
                                onReassign={
                                  page.canReassign(task)
                                    ? () => page.reassign(task)
                                    : undefined
                                }
                                priority={page.priorityOf(task, section.tasks)}
                                onDelete={
                                  page.canRemove(task)
                                    ? () => page.remove(task)
                                    : undefined
                                }
                              />
                            )}
                          </For>
                        </ul>
                      </section>
                    )}
                  </For>
                </div>
              </Match>
            </Switch>
          );
        }}
      </TabContent>
    </div>
  );
}
