import { Button, Menu, Sheet } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PlusIcon from 'lucide-solid/icons/plus';
import CloseIcon from 'lucide-solid/icons/x';
import { For, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import SearchField from '@/shared/ui/SearchField/SearchField';
import { useSelectSheet } from './SelectSheet.hooks';
import styles from './SelectSheet.module.css';
import type { SelectItem, SelectSheetProps } from './SelectSheet.types';

function ItemText(props: { item: SelectItem }) {
  return (
    <>
      {props.item.leading?.()}
      <Show when={props.item.icon}>
        {(icon) => (
          <Dynamic
            component={icon()}
            class={styles.icon}
            data-tone={props.item.tone}
          />
        )}
      </Show>
      <span class={styles.text}>
        <span class={styles.title}>{props.item.title}</span>
        <Show when={props.item.description}>
          <span class={styles.description}>{props.item.description}</span>
        </Show>
      </span>
      <Show when={props.item.tag}>
        <span class={styles.tag}>{props.item.tag}</span>
      </Show>
    </>
  );
}

/**
 * La hoja para elegir de una lista: título, descripción, buscador (con más de 5), lista con grupos, y
 * «agregar» al final. Única selección: check a la derecha; múltiple: casilla. Se elige al tocar o con confirmación.
 */
export default function SelectSheet(props: SelectSheetProps) {
  const sheet = useSelectSheet(props);

  return (
    <Sheet
      open={props.open}
      subtitle={props.kicker}
      title={props.title}
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <Show when={props.description}>
          <p class={styles.intro}>{props.description}</p>
        </Show>
        <Show when={sheet.searchable()}>
          <SearchField
            value={sheet.query()}
            label={props.searchLabel ?? 'Buscar'}
            onInput={sheet.setQuery}
          />
        </Show>
        <div class={styles.list} data-select-list>
          <Show when={props.selection === 'single' && props.noneLabel}>
            {(label) => (
              <div class={styles.entry}>
                <button
                  type="button"
                  class={styles.option}
                  data-flat
                  aria-pressed={sheet.selected().length === 0}
                  onClick={() => sheet.choose(null)}
                >
                  <span class={styles.text}>
                    <span class={styles.title}>{label()}</span>
                  </span>
                  <Show when={sheet.selected().length === 0}>
                    <CheckIcon class={styles.check} aria-hidden="true" />
                  </Show>
                </button>
              </div>
            )}
          </Show>
          <For
            each={sheet.sections()}
            fallback={
              <p class={styles.empty}>
                {sheet.items().length === 0
                  ? (props.emptyLabel ?? 'Nada coincide.')
                  : 'Nada coincide.'}
              </p>
            }
          >
            {(section) => (
              // biome-ignore lint/a11y/useSemanticElements: fieldset arrastra estilos de formulario que no queremos
              <div role="group" aria-label={section.group?.title}>
                <Show
                  when={section.group !== null || sheet.sections().length > 1}
                >
                  <h3 class={styles.heading}>
                    {section.group?.title ?? props.ungroupedTitle ?? 'Otros'}
                  </h3>
                </Show>
                <For each={section.items}>
                  {(item) => (
                    <div class={styles.entry}>
                      {props.selection === 'single' ? (
                        <button
                          type="button"
                          class={styles.option}
                          data-flat
                          aria-pressed={sheet.isSelected(item.id)}
                          onClick={() => sheet.choose(item.id)}
                        >
                          <ItemText item={item} />
                          <Show when={sheet.isSelected(item.id)}>
                            <CheckIcon
                              class={styles.check}
                              aria-hidden="true"
                            />
                          </Show>
                        </button>
                      ) : (
                        <label class={styles.option}>
                          <input
                            type="checkbox"
                            class={styles.checkbox}
                            checked={sheet.isSelected(item.id)}
                            disabled={
                              sheet.full() && !sheet.isSelected(item.id)
                            }
                            onChange={() => sheet.toggle(item.id)}
                          />
                          <ItemText item={item} />
                        </label>
                      )}
                      <Show when={sheet.actions(item)}>
                        {(actions) => (
                          <div class={styles.actions}>
                            <Menu
                              label={`Opciones de «${item.title}»`}
                              trigger={{
                                icon: EllipsisVerticalIcon,
                                size: 'sm',
                              }}
                              items={actions()}
                            />
                          </div>
                        )}
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            )}
          </For>
        </div>
        <Show when={props.create}>
          {(create) => (
            <div>
              <Button icon={PlusIcon} onClick={sheet.create}>
                {create().label}
              </Button>
            </div>
          )}
        </Show>
        <Show when={sheet.mode() === 'confirm'}>
          <div class={styles.footer}>
            <p class={styles.count}>
              {sheet.selected().length}{' '}
              {sheet.selected().length === 1 ? 'elegido' : 'elegidos'}
            </p>
            <div class={styles.row}>
              <Button icon={CloseIcon} onClick={sheet.clear}>
                Quitar
              </Button>
              <Button icon={CheckIcon} variant="solid" onClick={sheet.confirm}>
                {props.confirmLabel ?? 'Aplicar'}
              </Button>
            </div>
          </div>
        </Show>
      </div>
    </Sheet>
  );
}
