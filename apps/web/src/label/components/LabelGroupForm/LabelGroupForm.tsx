import {
  type LabelGroup,
  MAX_LABEL_GROUP_LENGTH,
} from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import type { SaveOutcome } from '@/shared/form/form.types';
import { useForm } from '@/shared/form/useForm.hooks';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import { groupFormErrors } from '../../label.utils';

type Props = {
  /** El grupo que se renombra; sin esto, se crea uno nuevo. */
  group?: LabelGroup;
  /** Guarda el nombre; dice si salió bien o por qué no. */
  onSubmit: (name: string) => Promise<SaveOutcome>;
  /** Ya se guardó: quien aloja el formulario decide qué hacer (cerrar la hoja, volver…). */
  onSaved: () => void;
  onCancel: () => void;
};

/** Crear o renombrar un grupo de etiquetas. No sabe dónde se muestra. */
export default function LabelGroupForm(props: Props) {
  const [name, setName] = createSignal(props.group?.name ?? '');
  const form = useForm<{ name: string }, 'name'>({
    fields: ['name'],
    validate: groupFormErrors,
    save: (values) => props.onSubmit(values.name.trim()),
    fallbackMessage: 'No se pudo guardar el grupo.',
  });

  async function submit() {
    if (await form.submit({ name: name() })) props.onSaved();
  }

  return (
    <>
      <FieldGroup hint="Un grupo reúne etiquetas parecidas: ordena el selector y los filtros.">
        <FieldRow label="Nombre" error={form.errors().name}>
          <input
            ref={form.ref('name')}
            class={fieldStyles.input}
            value={name()}
            maxLength={MAX_LABEL_GROUP_LENGTH}
            placeholder="Áreas, proyectos…"
            aria-invalid={form.errors().name ? 'true' : undefined}
            onInput={(event) => {
              setName(event.currentTarget.value);
              form.clear('name');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submit();
            }}
          />
        </FieldRow>
      </FieldGroup>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel={props.group ? 'Guardar' : 'Crear grupo'}
        onSubmit={() => void submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
