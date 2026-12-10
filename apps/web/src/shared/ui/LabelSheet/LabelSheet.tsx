import {
  type CatalogLabel,
  type LabelGroup,
  MAX_LABEL_LENGTH,
} from '@colaboradocs/review-core';
import {
  BottomSheet,
  Button,
  type SheetLayerProps,
} from '@colaboradocs/review-ui';
import CheckIcon from 'lucide-solid/icons/check';
import CloseIcon from 'lucide-solid/icons/x';
import { createSignal, For, Show } from 'solid-js';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import styles from './LabelSheet.module.css';

/** Lo que resuelve la hoja: el nombre y el grupo (`null`: sin grupo). */
export type LabelSheetResult = { name: string; groupId: string | null };

type Props = SheetLayerProps<LabelSheetResult> & {
  /** La etiqueta que se edita; sin esto, se crea una nueva. */
  label?: CatalogLabel;
  /** Los grupos entre los que elegir. */
  groups: LabelGroup[];
  /** Al crear, el grupo con el que empieza (el de la sección donde se pulsó). */
  groupId?: string | null;
};

/** Crear o editar una etiqueta: su nombre y su grupo. Resuelve con ambos; sin resultado si se cancela. */
export default function LabelSheet(props: Props) {
  const [name, setName] = createSignal(props.label?.name ?? '');
  const [groupId, setGroupId] = createSignal(
    props.label?.groupId ?? props.groupId ?? '',
  );
  const valid = () => name().trim() !== '';

  function save() {
    if (valid())
      props.close({ name: name().trim(), groupId: groupId() || null });
  }

  return (
    <BottomSheet
      open={props.open}
      kicker="Etiquetas"
      title={props.label ? 'Editar la etiqueta' : 'Nueva etiqueta'}
      compact
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <FieldGroup hint="Al cambiarla, cambia en todo lo que la lleva: tareas, documentos y presentaciones.">
          <FieldRow label="Nombre">
            <input
              class={fieldStyles.input}
              value={name()}
              maxLength={MAX_LABEL_LENGTH}
              placeholder="Una línea de trabajo, un proyecto…"
              onInput={(event) => setName(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') save();
              }}
            />
          </FieldRow>
          <Show when={props.groups.length > 0}>
            <FieldRow label="Grupo">
              <select
                class={fieldStyles.input}
                value={groupId()}
                onChange={(event) => setGroupId(event.currentTarget.value)}
              >
                <option value="">Sin grupo</option>
                <For each={props.groups}>
                  {(group) => <option value={group.id}>{group.name}</option>}
                </For>
              </select>
            </FieldRow>
          </Show>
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
            {props.label ? 'Guardar' : 'Crear etiqueta'}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
