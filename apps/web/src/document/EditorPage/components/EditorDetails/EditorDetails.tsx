import {
  type DocumentKind,
  MAX_DOCUMENT_DESCRIPTION_LENGTH,
  MAX_DOCUMENT_TITLE_LENGTH,
} from '@colaboradocs/review-core';
import { Show } from 'solid-js';
import { kindItems } from '@/document/components/DocumentForm/DocumentForm.utils';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import TextAreaField from '@/shared/ui/TextAreaField/TextAreaField';
import { DATE_HINTS } from './EditorDetails.constants';
import styles from './EditorDetails.module.css';
import type { EditorDetailsProps } from './EditorDetails.types';

/**
 * Los datos del documento, a la vista antes del contenido (se editan en el sitio, sin hoja ni
 * menú), en dos grupos: lo que dice el documento y cómo se clasifica.
 */
export default function EditorDetails(props: EditorDetailsProps) {
  const set = <K extends keyof EditorDetailsProps['details']>(
    key: K,
    value: EditorDetailsProps['details'][K],
  ) => props.onChange({ ...props.details, [key]: value });

  return (
    <div class={styles.details}>
      <FieldGroup hint="La descripción aparece en la tarjeta del inicio. Cambiar el título no cambia la dirección.">
        <FieldRow label="Título" error={props.errors.title}>
          <input
            class={fieldStyles.input}
            value={props.details.title}
            maxLength={MAX_DOCUMENT_TITLE_LENGTH}
            required
            aria-invalid={props.errors.title ? 'true' : undefined}
            onInput={(event) => set('title', event.currentTarget.value)}
          />
        </FieldRow>
        <TextAreaField
          label="Descripción"
          value={props.details.description}
          maxLength={MAX_DOCUMENT_DESCRIPTION_LENGTH}
          error={props.errors.description}
          placeholder="—"
          onInput={(value) => set('description', value)}
        />
      </FieldGroup>
      <FieldGroup hint={DATE_HINTS[props.details.type]}>
        <ItemSelectField
          label="Tipo"
          kicker="Documento"
          placeholder="Otro"
          selection="single"
          items={kindItems('Otro')}
          value={[props.details.type]}
          onChange={(ids) =>
            set('type', (ids[0] as DocumentKind | undefined) ?? 'other')
          }
        />
        <FieldRow label="Fecha">
          <input
            class={fieldStyles.input}
            type="date"
            value={props.details.date}
            onInput={(event) => set('date', event.currentTarget.value)}
          />
        </FieldRow>
        <Show when={props.details.type === 'initiative'}>
          <FieldRow label="Responsable">
            <button
              type="button"
              data-flat
              class={`${fieldStyles.input} ${styles.pick}`}
              onClick={() => props.onPickPeople('owner')}
            >
              {props.details.owner || 'Elegir…'}
            </button>
          </FieldRow>
        </Show>
        <Show when={props.details.type === 'minutes'}>
          <FieldRow label="Participantes">
            <button
              type="button"
              data-flat
              class={`${fieldStyles.input} ${styles.pick}`}
              onClick={() => props.onPickPeople('attendees')}
            >
              {props.details.attendees || 'Elegir…'}
            </button>
          </FieldRow>
        </Show>
      </FieldGroup>
    </div>
  );
}
