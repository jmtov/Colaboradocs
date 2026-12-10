import {
  type CatalogLabel,
  groupLabels,
  type LabelGroup,
  MAX_LABELS_PER_ITEM,
  matchesLabelQuery,
} from '@colaboradocs/review-core';
import { createMemo, createSignal, For, Show } from 'solid-js';
import SearchField from '@/shared/ui/SearchField/SearchField';
import styles from './LabelPicker.module.css';

type Props = {
  /** El catálogo: las etiquetas que se pueden elegir. */
  options: CatalogLabel[];
  /** Sus grupos: ordenan la lista en secciones. */
  groups: LabelGroup[];
  /** Los ids elegidos. */
  selected: string[];
  onChange: (selected: string[]) => void;
};

/**
 * Elegir varias etiquetas del catálogo con casillas, por grupo y con un buscador (como el de documentos):
 * sirve para muchas etiquetas. Tiene tope (`MAX_LABELS_PER_ITEM`): al llegar, las demás se deshabilitan.
 */
export default function LabelPicker(props: Props) {
  const [query, setQuery] = createSignal('');
  const sections = createMemo(() =>
    groupLabels(
      props.options.filter((label) => matchesLabelQuery(label.name, query())),
      props.groups,
    ),
  );
  const full = () => props.selected.length >= MAX_LABELS_PER_ITEM;

  function toggle(id: string) {
    props.onChange(
      props.selected.includes(id)
        ? props.selected.filter((item) => item !== id)
        : [...props.selected, id],
    );
  }

  return (
    <div class={styles.picker}>
      <SearchField
        value={query()}
        label="Buscar etiquetas"
        onInput={setQuery}
      />
      <div class={styles.list}>
        <For
          each={sections()}
          fallback={<p class={styles.empty}>Ninguna etiqueta coincide.</p>}
        >
          {(section) => (
            // biome-ignore lint/a11y/useSemanticElements: fieldset arrastra estilos de formulario que no queremos
            <div role="group" aria-label={section.group?.name ?? 'Sin grupo'}>
              <Show when={section.group || sections().length > 1}>
                <h3 class={styles.heading}>
                  {section.group?.name ?? 'Sin grupo'}
                </h3>
              </Show>
              <For each={section.labels}>
                {(label) => (
                  <label class={styles.option}>
                    <input
                      type="checkbox"
                      class={styles.checkbox}
                      checked={props.selected.includes(label.id)}
                      disabled={full() && !props.selected.includes(label.id)}
                      onChange={() => toggle(label.id)}
                    />
                    <span class={styles.name}>{label.name}</span>
                  </label>
                )}
              </For>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
