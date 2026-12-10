import { BottomSheet } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import { For, Show } from 'solid-js';
import SearchField from '@/shared/ui/SearchField/SearchField';
import { useChoiceSheet } from './ChoiceSheet.hooks';
import styles from './ChoiceSheet.module.css';
import type { ChoiceSheetProps } from './ChoiceSheet.types';

/** Elegir una opción de una lista; tocar una la elige y cierra la hoja. Con más de 5, lleva buscador. */
export default function ChoiceSheet(props: ChoiceSheetProps) {
  const sheet = useChoiceSheet(props);

  const row = (id: string | null, label: string, hint?: string) => (
    <li>
      <button
        type="button"
        class={styles.option}
        data-flat
        aria-pressed={props.current === id}
        onClick={() => sheet.choose(id)}
      >
        <span class={styles.label}>{label}</span>
        <Show when={hint}>
          <span class={styles.hint}>{hint}</span>
        </Show>
        <Show when={props.current === id}>
          <CheckIcon class={styles.check} aria-hidden="true" />
        </Show>
      </button>
    </li>
  );

  return (
    <BottomSheet
      open={props.open}
      kicker={props.kicker}
      title={props.title}
      compact
      tall
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <Show when={sheet.searchable()}>
          <SearchField
            value={sheet.query()}
            label={props.placeholder ?? 'Buscar'}
            onInput={sheet.setQuery}
          />
        </Show>
        <ul class={styles.list}>
          <Show when={sheet.showNone() && props.noneLabel}>
            {(label) => row(null, label())}
          </Show>
          <For each={sheet.shown()}>
            {(option) => row(option.id, option.label, option.hint)}
          </For>
          <Show when={sheet.shown().length === 0 && !sheet.showNone()}>
            <li class={styles.empty}>Nada coincide.</li>
          </Show>
        </ul>
      </div>
    </BottomSheet>
  );
}
