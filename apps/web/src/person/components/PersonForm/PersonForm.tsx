import { MAX_NAME_LENGTH, MAX_ROLE_LENGTH } from '@colaboradocs/review-core';
import type { PersonEdit } from '@colaboradocs/review-ui';
import { createSignal, Show } from 'solid-js';
import type { FieldErrors, SaveOutcome } from '@/shared/form/form.types';
import { useForm } from '@/shared/form/useForm.hooks';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import styles from './PersonForm.module.css';

type Field = 'name' | 'municipality';

type Props = {
  /** La persona con lo que tiene hoy; sin esto, se agrega una nueva (con «Administrador»). */
  value?: PersonEdit;
  /** Cómo se llama el rol aquí («Municipio»). */
  roleLabel: string;
  /** Guarda; dice si salió bien o por qué no. */
  onSubmit: (value: PersonEdit) => Promise<SaveOutcome>;
  onSaved: () => void;
  onCancel: () => void;
};

/** Qué falta para guardar a una persona. */
export function personFormErrors(
  form: PersonEdit,
  roleLabel: string,
): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {};
  if (form.name.trim() === '') errors.name = 'Escribe el nombre.';
  if (form.municipality.trim() === '') {
    errors.municipality = `Escribe ${roleLabel.toLowerCase()}.`;
  }
  return errors;
}

/** Editar a una persona de Accesos: su nombre y su rol. No sabe dónde se muestra. */
export default function PersonForm(props: Props) {
  const [name, setName] = createSignal(props.value?.name ?? '');
  const [municipality, setMunicipality] = createSignal(
    props.value?.municipality ?? '',
  );
  const [isAdmin, setIsAdmin] = createSignal(false);
  const form = useForm<PersonEdit, Field>({
    fields: ['name', 'municipality'],
    validate: (value) => personFormErrors(value, props.roleLabel),
    save: props.onSubmit,
    fallbackMessage: 'No se pudo guardar a la persona.',
  });

  async function submit() {
    const saved = await form.submit({
      name: name().trim().replace(/\s+/g, ' '),
      municipality: municipality().trim(),
      ...(props.value ? {} : { isAdmin: isAdmin() }),
    });
    if (saved) props.onSaved();
  }

  const field = (
    key: Field,
    value: () => string,
    set: (value: string) => void,
    max: number,
  ) => (
    <input
      ref={form.ref(key)}
      class={fieldStyles.input}
      value={value()}
      maxLength={max}
      aria-invalid={form.errors()[key] ? 'true' : undefined}
      onInput={(event) => {
        set(event.currentTarget.value);
        form.clear(key);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') void submit();
      }}
    />
  );

  return (
    <>
      <FieldGroup>
        <FieldRow label="Nombre" error={form.errors().name}>
          {field('name', name, setName, MAX_NAME_LENGTH)}
        </FieldRow>
        <FieldRow label={props.roleLabel} error={form.errors().municipality}>
          {field(
            'municipality',
            municipality,
            setMunicipality,
            MAX_ROLE_LENGTH,
          )}
        </FieldRow>
      </FieldGroup>
      <Show when={!props.value}>
        <FieldGroup hint="Puede agregar y quitar personas, salvo a quien le dio acceso.">
          <FieldRow label="Administrador">
            <input
              type="checkbox"
              class={styles.check}
              checked={isAdmin()}
              onChange={(event) => setIsAdmin(event.currentTarget.checked)}
            />
          </FieldRow>
        </FieldGroup>
      </Show>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel={props.value ? 'Guardar' : 'Agregar'}
        onSubmit={() => void submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
