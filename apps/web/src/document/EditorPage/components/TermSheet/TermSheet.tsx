import {
  Button,
  FieldInput,
  FieldRow,
  Group,
  Sheet,
  TextAreaRow,
} from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import TrashIcon from 'lucide-solid/icons/trash';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, Show } from 'solid-js';
import styles from './TermSheet.module.css';
import type { TermSheetProps } from './TermSheet.types';

/** Un término del glosario: su texto, su definición y cómo se enlaza en el documento. */
export default function TermSheet(props: TermSheetProps) {
  const [term, setTerm] = createSignal(props.term);
  const [definition, setDefinition] = createSignal(props.definition);
  const [forms, setForms] = createSignal(props.forms);
  const [tried, setTried] = createSignal(false);
  const missing = (value: string, message: string) =>
    tried() && value.trim() === '' ? message : undefined;

  function apply() {
    setTried(true);
    if (term().trim() === '' || definition().trim() === '') return;
    props.close({
      term: term().trim(),
      definition: definition().trim(),
      forms: forms(),
    });
  }

  return (
    <Sheet
      open={props.open}
      subtitle="Glosario"
      title={props.isNew ? 'Agregar un término' : props.term}
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <Group
          title="Término"
          hint="«Aparece como» es cómo se escribe en el texto, en minúsculas y separado por comas (p. ej. veeduría, veedurías): esas palabras se enlazan solas a la definición. Vacío, no se enlaza."
        >
          <FieldRow
            label="Término"
            error={missing(term(), 'Escribe el término.')}
          >
            <FieldInput
              value={term()}
              maxLength={120}
              onInput={(event) => setTerm(event.currentTarget.value)}
            />
          </FieldRow>
          <TextAreaRow
            label="Definición"
            value={definition()}
            error={missing(definition(), 'Escribe la definición.')}
            onInput={setDefinition}
          />
          <FieldRow label="Aparece como">
            <FieldInput
              value={forms()}
              placeholder="—"
              onInput={(event) => setForms(event.currentTarget.value)}
            />
          </FieldRow>
        </Group>

        <div class={styles.row}>
          <Show when={!props.isNew}>
            <Button
              icon={TrashIcon}
              tone="danger"
              onClick={() => props.close({ remove: true })}
            >
              Quitar término
            </Button>
          </Show>
          <span class={styles.gap} />
          <Button icon={CloseIcon} onClick={() => props.close()}>
            Cancelar
          </Button>
          <Button icon={CheckIcon} variant="solid" onClick={apply}>
            Aplicar
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
