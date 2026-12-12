import { Button } from '@colaboradocs/review-ui';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import PlusIcon from 'lucide-solid/icons/plus';
import SearchXIcon from 'lucide-solid/icons/search-x';
import XIcon from 'lucide-solid/icons/x';
import {
  createComputed,
  createSignal,
  For,
  Match,
  Show,
  Switch,
} from 'solid-js';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import StateCard from '@/shared/ui/StateCard/StateCard';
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

const CREATE_HINT = 'Crea una con «Nueva tarea».';

/** Qué decir cuando no hay ninguna tarea que mostrar. */
function emptyState(page: {
  pinnedKind(): 'label' | 'document' | null;
  scope(): TaskScope;
}): { title: string; description?: string } {
  if (page.pinnedKind() === 'document') {
    return {
      title: 'Este documento no tiene tareas',
      description: CREATE_HINT,
    };
  }
  if (page.pinnedKind() === 'label') {
    return { title: 'Esta etiqueta no tiene tareas', description: CREATE_HINT };
  }
  if (page.scope() === 'team') return { title: 'El equipo no tiene tareas' };
  return { title: 'No tienes tareas', description: CREATE_HINT };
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
                <LoadFailure subject="las tareas" onRetry={page.retry} />
              </Match>
              <Match when={page.sections().length === 0 || !page.hasAny()}>
                <Show
                  when={page.hasAny()}
                  fallback={
                    <StateCard icon={ListChecksIcon} {...emptyState(page)} />
                  }
                >
                  <StateCard
                    compact
                    icon={SearchXIcon}
                    title="Ninguna tarea coincide"
                    description="Cambia los filtros para ver otros resultados."
                    action={{
                      label: 'Quitar el filtro',
                      icon: XIcon,
                      onClick: page.clearFilter,
                    }}
                  />
                </Show>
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
