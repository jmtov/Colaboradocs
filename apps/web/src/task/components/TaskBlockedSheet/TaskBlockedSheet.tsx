import {
  MAX_BLOCKED_REASON_LENGTH,
  type Task,
} from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import { Button } from '@enrique/ui';
import UnlockIcon from 'lucide-solid/icons/lock-open';
import { createSignal, Show } from 'solid-js';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import styles from './TaskBlockedSheet.module.css';

/** Lo que devuelve la hoja: el motivo del bloqueo, o `null` para quitarlo. */
export type BlockedResult = { blockedReason: string | null };

type Props = SheetLayerProps<BlockedResult> & { task: Task };

/** Marca una tarea como bloqueada con lo que la frena, o quita el bloqueo. Sin motivo, se pide uno. */
export default function TaskBlockedSheet(props: Props) {
  const [reason, setReason] = createSignal(props.task.blockedReason ?? '');
  const [error, setError] = createSignal<string | undefined>();

  function save() {
    const text = reason().trim();
    if (!text) {
      setError('Escribe qué la frena.');
      return;
    }
    props.close({ blockedReason: text });
  }

  return (
    <FormSheet
      open={props.open}
      kicker="Tarea"
      title={
        props.task.blockedReason ? 'Cambiar el bloqueo' : 'Marcar bloqueada'
      }
      onClose={props.onClose}
    >
      <FieldGroup hint="Se ve en la lista para que el equipo sepa qué falta.">
        <FieldRow label="Qué la frena" error={error()}>
          <input
            class={fieldStyles.input}
            value={reason()}
            maxLength={MAX_BLOCKED_REASON_LENGTH}
            placeholder="Falta el audio del podcast"
            aria-invalid={error() ? 'true' : undefined}
            onInput={(event) => {
              setReason(event.currentTarget.value);
              setError(undefined);
            }}
          />
        </FieldRow>
      </FieldGroup>
      <Show when={props.task.blockedReason}>
        <div class={styles.release}>
          <Button
            icon={UnlockIcon}
            onClick={() => props.close({ blockedReason: null })}
          >
            Quitar el bloqueo
          </Button>
        </div>
      </Show>
      <FormActions
        submitLabel="Guardar"
        onSubmit={save}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
