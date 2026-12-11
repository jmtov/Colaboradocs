import { For, Show } from 'solid-js';
import CollapsibleSection from '@/document/DocumentPage/components/CollapsibleSection/CollapsibleSection';
import CardGrid from '../CardGrid/CardGrid';
import GridMessage from '../GridMessage/GridMessage';
import LabelCard from '../LabelCard/LabelCard';
import { useLabelsTab } from './LabelsTab.hooks';
import styles from './LabelsTab.module.css';

/** El tab de etiquetas: las tarjetas de cada una, bajo el nombre de su grupo («Ciclos», «Ejes»…). */
export default function LabelsTab() {
  const tab = useLabelsTab();

  return (
    <section class={styles.section}>
      <Show
        when={tab.sections().length > 0}
        fallback={
          <CardGrid>
            <GridMessage>Todavía no hay etiquetas.</GridMessage>
          </CardGrid>
        }
      >
        <For each={tab.sections()}>
          {(section) => (
            <CollapsibleSection
              id={`labels-${section.id}`}
              title={section.title}
              class={styles.group}
            >
              <CardGrid>
                <For each={section.labels}>
                  {(label) => (
                    <LabelCard
                      label={label}
                      group={section.id === 'none' ? undefined : section.title}
                    />
                  )}
                </For>
              </CardGrid>
            </CollapsibleSection>
          )}
        </For>
      </Show>
    </section>
  );
}
