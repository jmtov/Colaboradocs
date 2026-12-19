import { SLIDE_TEMPLATES } from '@colaboradocs/deck-core';
import type { MenuGroup } from '@enrique/ui';
import { Dot, Menu, useOverlay } from '@enrique/ui';
import ArrowDownIcon from 'lucide-solid/icons/arrow-down';
import ArrowUpIcon from 'lucide-solid/icons/arrow-up';
import CopyIcon from 'lucide-solid/icons/copy';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PlusIcon from 'lucide-solid/icons/plus';
import TrashIcon from 'lucide-solid/icons/trash';
import { For, Show } from 'solid-js';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';
import { issuesOfSlide } from '@/deck/DeckEditorPage/features/deck/deck.utils';
import styles from './SlideList.module.css';
import { slideLabel, slideSummary } from './SlideList.utils';

const addItems = (after: number) => [
  ...SLIDE_TEMPLATES.map((template) => ({
    label: template.label,
    description: template.help,
    icon: PlusIcon,
    onSelect: () => deckStore.addSlide(template.id, after),
  })),
];

/** Las acciones de una slide de la lista: moverla, duplicarla, agregar otra después y eliminarla. */
function rowMenu(
  index: number,
  confirm: ReturnType<typeof useOverlay>['confirm'],
): MenuGroup[] {
  const last = deckStore.deck.slides.length - 1;
  return [
    {
      items: [
        {
          label: 'Subir',
          icon: ArrowUpIcon,
          disabled: index === 0,
          onSelect: () => deckStore.moveSlide(index, index - 1),
        },
        {
          label: 'Bajar',
          icon: ArrowDownIcon,
          disabled: index === last,
          onSelect: () => deckStore.moveSlide(index, index + 1),
        },
        {
          label: 'Duplicar',
          icon: CopyIcon,
          onSelect: () => deckStore.duplicateSlide(index),
        },
      ],
    },
    { label: 'Agregar después', items: addItems(index) },
    {
      items: [
        {
          label: 'Eliminar',
          icon: TrashIcon,
          tone: 'danger' as const,
          disabled: last === 0,
          onSelect: () => {
            void confirm({
              title: '¿Eliminar esta slide?',
              message: 'Se puede recuperar con Deshacer.',
              tone: 'danger',
            }).then((ok) => {
              if (ok) deckStore.removeSlide(index);
            });
          },
        },
      ],
    },
  ];
}

/** La lista de slides. `onSelect` avisa cuando se elige una (p. ej. para cerrar la hoja que la lleva). */
export default function SlideList(props: { onSelect?: () => void }) {
  const overlay = useOverlay();
  return (
    <div class={styles.wrapper}>
      <ol class={styles.list}>
        <For each={deckStore.deck.slides}>
          {(slide, i) => (
            <li
              class={styles.row}
              classList={{
                [styles.on as string]: i() === deckStore.slideIndex(),
              }}
            >
              <button
                type="button"
                class={styles.item}
                onClick={() => {
                  deckStore.select(i());
                  props.onSelect?.();
                }}
              >
                <span class={styles.number}>
                  {String(i() + 1).padStart(2, '0')}
                </span>
                <span class={styles.text}>
                  <span class={styles.label}>{slideLabel(slide)}</span>
                  <small class={styles.kind}>{slideSummary(slide)}</small>
                </span>
                <Show when={issuesOfSlide(deckStore.issues(), i()).length > 0}>
                  <Dot
                    tone="warning"
                    ring
                    tooltip={issuesOfSlide(deckStore.issues(), i())
                      .map((issue) => issue.message)
                      .join(' · ')}
                  />
                </Show>
              </button>
              <span class={styles.more}>
                <Menu
                  label={'Acciones de la slide'}
                  trigger={{ icon: EllipsisVerticalIcon, size: 'xxs' }}
                  groups={rowMenu(i(), overlay.confirm)}
                />
              </span>
            </li>
          )}
        </For>
      </ol>
      <div>
        <Menu
          label={'Agregar slide al final'}
          trigger={{ icon: PlusIcon, label: 'Agregar slide', size: 'sm' }}
          groups={[
            {
              label: 'Agregar al final',
              items: addItems(deckStore.deck.slides.length - 1),
            },
          ]}
        />
      </div>
    </div>
  );
}
