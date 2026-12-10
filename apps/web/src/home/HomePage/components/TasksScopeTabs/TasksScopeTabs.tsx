import { useReview } from '@colaboradocs/review-ui';
import { onMount } from 'solid-js';
import {
  search,
  TASKS_PATH,
  TASKS_TEAM_PATH,
  tasksScopeFromSearch,
} from '@/shared/router/router';
import Tabs from '@/shared/ui/Tabs/Tabs';

/** Las subpestañas del tab de tareas: las mías o las del equipo (`/tareas?vista=equipo`), cada una con cuántas tiene pendientes. Van en el marco, a ancho completo, bajo los tabs de la home. */
export default function TasksScopeTabs() {
  const review = useReview();
  // Las del equipo se piden al entrar, para que su número esté a la vista.
  onMount(() => void review.tasks.loadTeam());

  /** Las sin hacer; `null` mientras no cargan (sin número). */
  const pending = (tasks: { doneAt: string | null }[] | null) =>
    tasks === null ? null : tasks.filter((task) => !task.doneAt).length;

  return (
    <Tabs
      label="De quién son las tareas"
      current={tasksScopeFromSearch(search())}
      roomy
      tabs={[
        {
          key: 'mine',
          label: 'Mías',
          href: TASKS_PATH,
          count: pending(review.tasks.tasks()),
        },
        {
          key: 'team',
          label: 'Equipo',
          href: TASKS_TEAM_PATH,
          count: pending(review.tasks.teamTasks()),
        },
      ]}
    />
  );
}
