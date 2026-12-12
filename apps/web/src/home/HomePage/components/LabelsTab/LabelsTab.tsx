import TagIcon from 'lucide-solid/icons/tag';
import { For, Show } from 'solid-js';
import CollapsibleSection from '@/shared/ui/CollapsibleSection/CollapsibleSection';
import StateCard from '@/shared/ui/StateCard/StateCard';
import CardGrid from '../CardGrid/CardGrid';
import LabelCard from '../LabelCard/LabelCard';
import ListPlaceholder from '../ListPlaceholder/ListPlaceholder';
import { useLabelsTab } from './LabelsTab.hooks';
import styles from './LabelsTab.module.css';

/** El tab de etiquetas: las tarjetas de cada una, bajo el nombre de su grupo («Ciclos», «Ejes»…). */
export default function LabelsTab() {
  const tab = useLabelsTab();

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
          when={tab.sections().length > 0}
          fallback={
            <StateCard
              icon={TagIcon}
              title="Todavía no hay etiquetas"
              description="Se crean en Configuración."
            />
          }
        >
          <For each={tab.sections()}>
            {(section) => (
              <CollapsibleSection
                id={`labels-${section.id}`}
                title={section.title}
                inset
                class={styles.group}
              >
                <CardGrid>
                  <For each={section.labels}>
                    {(label) => <LabelCard label={label} />}
                  </For>
                </CardGrid>
              </CollapsibleSection>
            )}
          </For>
        </Show>
      </Show>
    </section>
  );
}
