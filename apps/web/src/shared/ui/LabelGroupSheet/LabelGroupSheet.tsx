import {
  type LabelGroup,
  MAX_LABEL_GROUP_LENGTH,
} from '@colaboradocs/review-core';
import {
  BottomSheet,
  Button,
  type SheetLayerProps,
} from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal } from 'solid-js';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import styles from './LabelGroupSheet.module.css';

type Props = SheetLayerProps<string> & {
  /** El grupo que se renombra; sin esto, se crea uno nuevo. */
  group?: LabelGroup;
};

/** Crear o renombrar un grupo de etiquetas. Resuelve con el nombre; sin resultado si se cancela. */
export default function LabelGroupSheet(props: Props) {
  const [name, setName] = createSignal(props.group?.name ?? '');
  const valid = () => name().trim() !== '';

  function save() {
    if (valid()) props.close(name().trim());
  }

  return (
    <BottomSheet
      open={props.open}
      kicker="Etiquetas"
      title={props.group ? 'Renombrar el grupo' : 'Nuevo grupo'}
      compact
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup hint="Un grupo reúne etiquetas parecidas: ordena el selector y los filtros.">
          <FieldRow label="Nombre">
            <input
              class={fieldStyles.input}
              value={name()}
              maxLength={MAX_LABEL_GROUP_LENGTH}
              placeholder="Áreas, proyectos…"
              onInput={(event) => setName(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') save();
              }}
            />
          </FieldRow>
        </FieldGroup>
        <div class={styles.row}>
          <Button icon={CloseIcon} onClick={() => props.close()}>
            Cancelar
          </Button>
          <Button
            icon={CheckIcon}
            variant="primary"
            disabled={!valid()}
            onClick={save}
          >
            {props.group ? 'Guardar' : 'Crear grupo'}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
