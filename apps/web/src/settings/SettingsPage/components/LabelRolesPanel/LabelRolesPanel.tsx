import { Button, EmptyState, Menu, SectionTitle } from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PlusIcon from 'lucide-solid/icons/plus';
import TrashIcon from 'lucide-solid/icons/trash';
import UsersIcon from 'lucide-solid/icons/users';
import { For } from 'solid-js';
import { describePermissions } from '@/label/label.utils';
import { useLabelRolesPanel } from './LabelRolesPanel.hooks';
import styles from './LabelRolesPanel.module.css';

/** Los roles de etiqueta: quién cuida cada etiqueta y qué puede hacer. Las etiquetas y sus grupos se editan en la home, en la pestaña «Etiquetas»; aquí, los roles que se asignan desde la página de cada una. */
export default function LabelRolesPanel() {
  const panel = useLabelRolesPanel();

  return (
    <section class={styles.panel}>
      <div class={styles.heading}>
        <SectionTitle>Roles de etiqueta</SectionTitle>
        <Button icon={PlusIcon} onClick={panel.createRole}>
          Nuevo rol
        </Button>
      </div>
      <p class={styles.hint}>
        Quién cuida cada etiqueta (un eje, un ciclo). El rol dice qué puede
        hacer esa persona dentro de la etiqueta; cada etiqueta se asigna desde
        su página.
      </p>
      <ul class={styles.list}>
        <For
          each={panel.roles()}
          fallback={
            <li class={styles.emptyGroup}>
              <EmptyState
                compact
                icon={UsersIcon}
                title="Todavía no hay roles"
              />
            </li>
          }
        >
          {(role) => (
            <li class={styles.row}>
              <span class={styles.name}>
                {role.name}
                <span class={styles.detail}>
                  {describePermissions(role.permissions)}
                </span>
              </span>
              <Menu
                label={`Acciones del rol «${role.name}»`}
                trigger={{ icon: EllipsisVerticalIcon, size: 'sm' }}
                items={[
                  {
                    label: 'Editar',
                    icon: PencilIcon,
                    onSelect: () => panel.editRole(role),
                  },
                  {
                    label: 'Eliminar',
                    icon: TrashIcon,
                    tone: 'danger' as const,
                    onSelect: () => panel.removeRole(role),
                  },
                ]}
              />
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
