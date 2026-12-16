import { Collapsible, EmptyState, Menu } from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import FolderPlusIcon from 'lucide-solid/icons/folder-plus';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PlusIcon from 'lucide-solid/icons/plus';
import SearchXIcon from 'lucide-solid/icons/search-x';
import TagIcon from 'lucide-solid/icons/tag';
import TrashIcon from 'lucide-solid/icons/trash';
import { For, type JSX, Show } from 'solid-js';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import CardGrid from '../CardGrid/CardGrid';
import LabelCard from '../LabelCard/LabelCard';
import ListPlaceholder from '../ListPlaceholder/ListPlaceholder';
import { useLabelsTab } from './LabelsTab.hooks';
import styles from './LabelsTab.module.css';

/** El tab de etiquetas: las tarjetas de cada una, bajo el nombre de su grupo («Ciclos», «Ejes»…). Los admins también las crean, editan y borran, y ordenan los grupos. */
export default function LabelsTab() {
  const tab = useLabelsTab();

  /** «Nueva»: una etiqueta o un grupo (solo admins). */
  const newMenu = (): JSX.Element => (
    <Menu
      label="Nueva"
      trigger={{ icon: PlusIcon, label: 'Nueva', variant: 'solid' }}
      items={[
        {
          label: 'Nueva etiqueta',
          icon: TagIcon,
          onSelect: () => tab.create(null),
        },
        {
          label: 'Nuevo grupo',
          icon: FolderPlusIcon,
          onSelect: tab.createGroup,
        },
      ]}
    />
  );

  return (
    <section class={styles.section}>
      {/* Hasta que llega el catálogo no se sabe si hay etiquetas: cargando y fallo no son «no hay». */}
      <Show
        when={tab.status() === 'ready'}
        fallback={
          <ListPlaceholder
            failed={tab.status() === 'error'}
            subject="las etiquetas"
            onRetry={tab.retry}
          />
        }
      >
        <Show
          when={tab.searchable()}
          fallback={
            <Show when={tab.isAdmin()}>
              <div class={styles.toolbar}>{newMenu()}</div>
            </Show>
          }
        >
          <ListFilter
            summary={tab.summary()}
            placeholder="Buscar etiquetas"
            query={tab.query()}
            onQuery={tab.setQuery}
          >
            <Show when={tab.isAdmin()}>{newMenu()}</Show>
          </ListFilter>
        </Show>
        <Show
          when={tab.sections().length > 0 || tab.noMatch()}
          fallback={
            <EmptyState
              icon={TagIcon}
              title="Todavía no hay etiquetas"
              description={
                tab.isAdmin()
                  ? undefined
                  : 'Las crean quienes administran el espacio.'
              }
              action={
                tab.isAdmin()
                  ? {
                      label: 'Nueva etiqueta',
                      icon: PlusIcon,
                      onClick: () => tab.create(null),
                    }
                  : undefined
              }
            />
          }
        >
          <Show when={tab.noMatch()}>
            <EmptyState
              compact
              icon={SearchXIcon}
              title="Ninguna etiqueta coincide"
              description="Cambia la búsqueda para ver otros resultados."
            />
          </Show>
          <For each={tab.sections()}>
            {(section) => (
              <Collapsible
                title={section.title}
                inset
                class={styles.group}
                aside={
                  <Show when={tab.isAdmin() && section.group}>
                    {(group) => (
                      <Menu
                        label={`Acciones del grupo «${group().name}»`}
                        trigger={{ icon: EllipsisVerticalIcon, size: 'sm' }}
                        items={[
                          {
                            label: 'Nueva etiqueta aquí',
                            icon: PlusIcon,
                            onSelect: () => tab.create(group().id),
                          },
                          {
                            label: 'Renombrar',
                            icon: PencilIcon,
                            onSelect: () => tab.renameGroup(group()),
                          },
                          {
                            label: 'Eliminar el grupo',
                            icon: TrashIcon,
                            tone: 'danger' as const,
                            onSelect: () => tab.removeGroup(group()),
                          },
                        ]}
                      />
                    )}
                  </Show>
                }
              >
                <CardGrid>
                  <For
                    each={section.labels}
                    fallback={
                      <p class={styles.emptyGroup}>
                        Este grupo no tiene etiquetas.
                      </p>
                    }
                  >
                    {(label) => (
                      <LabelCard
                        label={label}
                        onEdit={
                          tab.isAdmin() ? () => tab.edit(label) : undefined
                        }
                        onRemove={
                          tab.isAdmin() ? () => tab.remove(label) : undefined
                        }
                      />
                    )}
                  </For>
                </CardGrid>
              </Collapsible>
            )}
          </For>
        </Show>
      </Show>
    </section>
  );
}
