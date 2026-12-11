import type { DocumentAccess } from '@colaboradocs/review-core';
import { Show } from 'solid-js';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import PickRow from '@/shared/ui/FieldGroup/PickRow';
import { editorsSummary } from './EditorSettings.utils';

type Props = {
  /** `undefined` mientras carga; `null` si el documento todavía no está publicado. */
  access: DocumentAccess | null | undefined;
  /** Abre la hoja de quién puede editar. */
  onChooseEditors: () => void;
};

/** La configuración del documento: por ahora, quién puede editarlo. Solo existe una vez publicado. (Quién lo creó y editó va en la página del documento.) */
export default function EditorSettings(props: Props) {
  return (
    <Show
      when={props.access}
      fallback={
        <FieldGroup
          hint={
            props.access === null
              ? 'Aquí se elige quién puede editar el documento, cuando esté publicado.'
              : undefined
          }
        >
          <FieldRow label="Quién puede editar">
            <span class={fieldStyles.input}>
              {props.access === null ? 'Sin publicar' : 'Cargando…'}
            </span>
          </FieldRow>
        </FieldGroup>
      }
    >
      {(access) => (
        <FieldGroup hint="Siempre pueden editar los admins y quien lo creó. Todo cambio queda en el historial.">
          <Show
            when={access().canManage}
            fallback={
              <FieldRow label="Quién puede editar">
                <span class={fieldStyles.input}>
                  {editorsSummary(access().editors)}
                </span>
              </FieldRow>
            }
          >
            <PickRow
              label="Quién puede editar"
              value={editorsSummary(access().editors)}
              onPick={props.onChooseEditors}
            />
          </Show>
        </FieldGroup>
      )}
    </Show>
  );
}
