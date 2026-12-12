import { Button, Sheet } from '@enrique/ui';
import BookOpenIcon from 'lucide-solid/icons/book-open';
import QuoteIcon from 'lucide-solid/icons/quote';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, For, Show } from 'solid-js';
import StateCard from '@/shared/ui/StateCard/StateCard';
import styles from './CitationSheet.module.css';
import type { CitationSheetProps } from './CitationSheet.types';

/** Elegir de la bibliografía a qué fuentes remite una cita («[2, 3]»). */
export default function CitationSheet(props: CitationSheetProps) {
  const [chosen, setChosen] = createSignal<number[]>(props.selected ?? []);

  function toggle(number: number, on: boolean) {
    setChosen((current) =>
      on ? [...current, number] : current.filter((item) => item !== number),
    );
  }

  return (
    <Sheet
      open={props.open}
      subtitle="Bibliografía"
      title={props.selected ? 'Editar la cita' : 'Insertar una cita'}
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <Show
          when={props.sources.length > 0}
          fallback={
            <StateCard
              compact
              icon={BookOpenIcon}
              title="Todavía no hay fuentes"
              description="Agrégalas en la bibliografía, al final del documento, y vuelve a intentarlo."
            />
          }
        >
          <p class={styles.text}>
            Elige una o varias fuentes: la cita queda como «[2, 3]»
            {props.selected ? '.' : ' donde está el cursor.'}
          </p>
          <Show when={props.note}>
            <p class={styles.text}>{props.note}</p>
          </Show>
          <ul class={styles.list}>
            <For each={props.sources}>
              {(source, index) => (
                <li>
                  <label class={styles.item}>
                    <input
                      type="checkbox"
                      class={styles.check}
                      checked={chosen().includes(index() + 1)}
                      onChange={(event) =>
                        toggle(index() + 1, event.currentTarget.checked)
                      }
                    />
                    <span class={styles.number}>[{index() + 1}]</span>
                    <span>{source.label || 'Sin referencia'}</span>
                  </label>
                </li>
              )}
            </For>
          </ul>
        </Show>

        <div class={styles.row}>
          <Button icon={CloseIcon} onClick={() => props.close()}>
            Cancelar
          </Button>
          <Button
            icon={QuoteIcon}
            variant="solid"
            disabled={chosen().length === 0}
            onClick={() => props.close([...chosen()].sort((a, b) => a - b))}
          >
            {props.selected ? 'Aplicar' : 'Insertar'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
