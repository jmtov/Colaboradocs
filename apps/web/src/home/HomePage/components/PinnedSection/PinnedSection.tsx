import type { DeckListItem } from '@colaboradocs/deck-core';
import type { DocumentListItem } from '@colaboradocs/review-core';
import PinIcon from 'lucide-solid/icons/pin';
import { For, Match, Show, Switch } from 'solid-js';
import CollapsibleSection from '@/shared/ui/CollapsibleSection/CollapsibleSection';
import CardGrid from '../CardGrid/CardGrid';
import DeckCard from '../DeckCard/DeckCard';
import DocumentCard from '../DocumentCard/DocumentCard';
import LabelCard from '../LabelCard/LabelCard';
import { usePinnedSection } from './PinnedSection.hooks';
import styles from './PinnedSection.module.css';

type Props = {
  documents: DocumentListItem[];
  decks: DeckListItem[];
  isAdmin: boolean;
  /** Tras archivar una presentación: volver a pedir la lista. */
  onDecksChange: () => void;
};

/** «Fijados»: bajo el título de la home, las tarjetas de lo que la persona fijó (las mismas de siempre). Sin nada fijado no se ve. */
export default function PinnedSection(props: Props) {
  const section = usePinnedSection(
    () => props.documents,
    () => props.decks,
  );

  return (
    <Show when={section.items().length > 0}>
      <div class={styles.inner}>
        <CollapsibleSection
          id="home-pinned"
          title="Fijados"
          note={`(${section.items().length})`}
          noteAlways
          inset
          icon={PinIcon}
          class={styles.section}
        >
          <CardGrid>
            <For each={section.items()}>
              {(item) => (
                <Switch>
                  <Match when={item.kind === 'document' && item}>
                    {(entry) => (
                      <DocumentCard
                        document={entry().document}
                        isAdmin={props.isAdmin}
                      />
                    )}
                  </Match>
                  <Match when={item.kind === 'deck' && item}>
                    {(entry) => (
                      <DeckCard
                        deck={entry().deck}
                        isAdmin={props.isAdmin}
                        onChange={props.onDecksChange}
                      />
                    )}
                  </Match>
                  <Match when={item.kind === 'label' && item}>
                    {(entry) => <LabelCard label={entry().label} />}
                  </Match>
                </Switch>
              )}
            </For>
          </CardGrid>
        </CollapsibleSection>
      </div>
    </Show>
  );
}
