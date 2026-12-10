import { BottomSheet, Button } from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import TrashIcon from 'lucide-solid/icons/trash';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, Show } from 'solid-js';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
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
    <BottomSheet
      open={props.open}
      kicker="Bibliografía"
      title={props.isNew ? 'Agregar una fuente' : `Fuente [${props.number}]`}
      compact
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup
          title="Fuente"
          hint="La referencia es lo que se lee en el pie del documento. El enlace es opcional."
        >
          <FieldRow label="Referencia" error={error()}>
            <textarea
              class={`${fieldStyles.input} ${styles.label}`}
              rows={1}
              maxLength={300}
              placeholder="Autor, título, año"
              value={label()}
              onInput={(event) => setLabel(event.currentTarget.value)}
            />
          </FieldRow>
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
              variant="danger"
              onClick={() => props.close({ remove: true })}
            >
              Quitar fuente
            </Button>
          </Show>
          <span class={styles.gap} />
          <Button icon={CloseIcon} onClick={() => props.close()}>
            Cancelar
          </Button>
          <Button icon={CheckIcon} variant="primary" onClick={apply}>
            Aplicar
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
