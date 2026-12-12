import { Button, Sheet } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import TrashIcon from 'lucide-solid/icons/trash';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, Show } from 'solid-js';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import TextAreaField from '@/shared/ui/TextAreaField/TextAreaField';
import styles from './SourceSheet.module.css';
import type { SourceSheetProps } from './SourceSheet.types';

/** Una fuente de la bibliografía: su referencia y, si la hay, su dirección. */
export default function SourceSheet(props: SourceSheetProps) {
  const [label, setLabel] = createSignal(props.label);
  const [url, setUrl] = createSignal(props.url);
  const [tried, setTried] = createSignal(false);
  const error = () =>
    tried() && label().trim() === '' ? 'Escribe la referencia.' : undefined;

  function apply() {
    setTried(true);
    if (label().trim() === '') return;
    props.close({ label: label().trim(), url: url().trim() });
  }

  return (
    <Sheet
      open={props.open}
      subtitle="Bibliografía"
      title={props.isNew ? 'Agregar una fuente' : `Fuente [${props.number}]`}
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <FieldGroup
          title="Fuente"
          hint="La referencia es lo que se lee en el pie del documento. El enlace es opcional."
        >
          <TextAreaField
            label="Referencia"
            value={label()}
            error={error()}
            maxLength={300}
            placeholder="Autor, título, año"
            onInput={setLabel}
          />
          <FieldRow label="Enlace">
            <input
              class={fieldStyles.input}
              value={url()}
              placeholder="https://… (opcional)"
              onInput={(event) => setUrl(event.currentTarget.value)}
            />
          </FieldRow>
        </FieldGroup>

        <div class={styles.row}>
          <Show when={!props.isNew && props.canRemove}>
            <Button
              icon={TrashIcon}
              tone="danger"
              onClick={() => props.close({ remove: true })}
            >
              Quitar fuente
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
