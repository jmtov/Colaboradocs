import type { DeckListItem } from '@colaboradocs/deck-core';
import type { EventDetail, EventMaterial } from '@colaboradocs/review-core';
import { useNotify, useReview } from '@colaboradocs/review-ui';
import { Collapsible, SelectSheet, useOverlay } from '@enrique/ui';
import PaperclipIcon from 'lucide-solid/icons/paperclip';
import { createResource, For, Show } from 'solid-js';
import AddCard from '../HomePage/components/AddCard/AddCard';
import CardGrid from '../HomePage/components/CardGrid/CardGrid';
import DeckCard from '../HomePage/components/DeckCard/DeckCard';
import DocumentCard from '../HomePage/components/DocumentCard/DocumentCard';
import styles from './EventMaterials.module.css';

type Props = {
  event: EventDetail;
  isAdmin: boolean;
  onChange: (event: EventDetail) => void;
};

const keyOf = (material: EventMaterial) => `${material.kind}:${material.id}`;

/** Los documentos y presentaciones de un evento; los admins los asocian y quitan. */
export default function EventMaterials(props: Props) {
  const review = useReview();
  const overlay = useOverlay();
  const notify = useNotify();
  // Sin presentaciones (o sin red), la sección sigue con los documentos.
  const [decks, { refetch }] = createResource(() =>
    review.fetchDecks().catch((): DeckListItem[] => []),
  );
  const linked = () => new Set(props.event.materials.map(keyOf));
  // Lo archivado sigue asociado, pero no está en estas listas y no se muestra.
  const documents = () =>
    (review.documents() ?? []).filter((item) =>
      linked().has(`document:${item.id}`),
    );
  const presentations = () =>
    (decks() ?? []).filter((item) => linked().has(`deck:${item.id}`));
  const count = () => documents().length + presentations().length;

  /** La lista completa con lo asociado ya elegido; se guarda lo que cambió. */
  async function choose() {
    const items = [
      ...(review.documents() ?? []).map((item) => ({
        id: `document:${item.id}`,
        title: item.title,
        group: 'document',
      })),
      ...(decks() ?? []).map((item) => ({
        id: `deck:${item.id}`,
        title: item.title,
        group: 'deck',
      })),
    ];
    const before = items
      .map((item) => item.id)
      .filter((id) => linked().has(id));
    const chosen = await overlay.sheet(SelectSheet, {
      subtitle: 'Eventos',
      title: 'Materiales',
      selection: 'multiple' as const,
      mode: 'confirm' as const,
      items,
      groups: [
        { id: 'document', title: 'Documentos' },
        { id: 'deck', title: 'Presentaciones' },
      ],
      selected: before,
      searchLabel: 'Buscar por título',
    });
    if (!chosen) return;
    const material = (key: string): EventMaterial => {
      const [kind, ...id] = key.split(':');
      return { kind: kind as EventMaterial['kind'], id: id.join(':') };
    };
    let latest: EventDetail | undefined;
    try {
      for (const key of chosen.filter((id) => !before.includes(id))) {
        latest = await review.events.attachMaterial(
          props.event.id,
          material(key),
        );
      }
      for (const key of before.filter((id) => !chosen.includes(id))) {
        latest = await review.events.detachMaterial(
          props.event.id,
          material(key),
        );
      }
    } catch {
      notify.error('No se pudieron guardar los materiales.');
    }
    if (latest) props.onChange(latest);
  }

  return (
    <Show when={props.isAdmin || count() > 0}>
      <Collapsible
        class={styles.materials}
        title="Materiales"
        icon={PaperclipIcon}
        note={`(${count()})`}
        noteAlways
      >
        {' '}
        <CardGrid>
          <For each={documents()}>
            {(document) => (
              <DocumentCard document={document} isAdmin={props.isAdmin} />
            )}
          </For>
          <For each={presentations()}>
            {(deck) => (
              <DeckCard
                deck={deck}
                isAdmin={props.isAdmin}
                onChange={() => void refetch()}
              />
            )}
          </For>
          <Show when={props.isAdmin}>
            <AddCard
              label="Asociar"
              hint="Documentos y presentaciones"
              onClick={() => void choose()}
            />
          </Show>
        </CardGrid>
      </Collapsible>
    </Show>
  );
}
