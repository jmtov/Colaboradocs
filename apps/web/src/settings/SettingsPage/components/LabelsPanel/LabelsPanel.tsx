import { Button, Menu } from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import FolderPlusIcon from 'lucide-solid/icons/folder-plus';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PlusIcon from 'lucide-solid/icons/plus';
import SearchXIcon from 'lucide-solid/icons/search-x';
import TagIcon from 'lucide-solid/icons/tag';
import TrashIcon from 'lucide-solid/icons/trash';
import UsersIcon from 'lucide-solid/icons/users';
import { For, Show } from 'solid-js';
import { describePermissions } from '@/label/label.utils';
import Link from '@/shared/router/Link';
import { labelPath } from '@/shared/router/router';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import SectionTitle from '@/shared/ui/SectionTitle/SectionTitle';
import StateCard from '@/shared/ui/StateCard/StateCard';
import { useLabelsPanel } from './LabelsPanel.hooks';
import styles from './LabelsPanel.module.css';

/** La lista cerrada de etiquetas, la misma para tareas, documentos y presentaciones, ordenada en grupos: las crean y editan los admins; el resto solo elige. */
export default function LabelsPanel() {
  const panel = useLabelsPanel();

  const buttons = (
    <>
      <Button
        icon={PlusIcon}
        variant="solid"
        onClick={() => panel.create(null)}
      >
        Nueva etiqueta
      </Button>
      <Button icon={FolderPlusIcon} onClick={panel.createGroup}>
        Nuevo grupo
      </Button>
    </>
  );
  const actions = <div class={styles.actions}>{buttons}</div>;

  return (
    <section class={styles.panel}>
      <p class={styles.hint}>
        Tareas, documentos y presentaciones pueden llevar varias etiquetas de
        esta lista (por ejemplo, una línea de trabajo o un proyecto). Sirven
        para filtrar. Los grupos las ordenan. Borrar una la quita de todo lo que
        la llevaba.
      </p>
      <Show when={panel.searchable()} fallback={actions}>
        <div class={styles.toolbar}>
          <ListFilter
            summary={panel.summary()}
            placeholder="Buscar etiquetas"
            query={panel.query()}
            onQuery={panel.setQuery}
          >
            {buttons}
          </ListFilter>
        </div>
      </Show>
      <Show
        when={!panel.isEmpty()}
        fallback={<StateCard icon={TagIcon} title="Todavía no hay etiquetas" />}
      >
        <Show when={panel.noMatch()}>
          <StateCard
            compact
            icon={SearchXIcon}
            title="Ninguna etiqueta coincide"
            description="Cambia los filtros para ver otros resultados."
          />
        </Show>
        <For each={panel.sections()}>
          {(section) => (
            <div class={styles.section}>
              <Show when={section.group || panel.hasGroups()}>
                <div class={styles.heading}>
                  <SectionTitle>
                    {section.group?.name ?? 'Sin grupo'}
                  </SectionTitle>
                  <Show when={section.group}>
                    {(group) => (
                      <Menu
                        label={`Acciones del grupo «${group().name}»`}
                        trigger={{ icon: EllipsisVerticalIcon, size: 'sm' }}
                        items={[
                          {
                            label: 'Nueva etiqueta aquí',
                            icon: PlusIcon,
                            onSelect: () => panel.create(group().id),
                          },
                          {
                            label: 'Renombrar',
                            icon: PencilIcon,
                            onSelect: () => panel.renameGroup(group()),
                          },
                          {
                            label: 'Eliminar el grupo',
                            icon: TrashIcon,
                            tone: 'danger' as const,
                            onSelect: () => panel.removeGroup(group()),
                          },
                        ]}
                      />
                    )}
                  </Show>
                </div>
              </Show>
              <ul class={styles.list}>
                <For
                  each={section.labels}
                  fallback={
                    <li class={styles.emptyGroup}>
                      Este grupo no tiene etiquetas.
                    </li>
                  }
                >
                  {(label) => (
                    <li class={styles.row}>
                      <Link class={styles.name} href={labelPath(label.id)}>
                        {label.name}
                      </Link>
                      <Menu
                        label={`Acciones de la etiqueta «${label.name}»`}
                        trigger={{ icon: EllipsisVerticalIcon, size: 'sm' }}
                        items={[
                          {
                            label: 'Editar',
                            icon: PencilIcon,
                            onSelect: () => panel.edit(label),
                          },
                          {
                            label: 'Eliminar',
                            icon: TrashIcon,
                            tone: 'danger' as const,
                            onSelect: () => panel.remove(label),
                          },
                        ]}
                      />
                    </li>
                  )}
                </For>
              </ul>
            </div>
          )}
        </For>
      </Show>
      <div class={styles.section}>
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
                <StateCard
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
      </div>
    </section>
  );
}
