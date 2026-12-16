import { MAX_NAME_LENGTH, MAX_ROLE_LENGTH } from '@colaboradocs/review-core';
import type { PersonEdit } from '@colaboradocs/review-ui';
import { FieldInput, FieldRow, Group } from '@enrique/ui';
import { createSignal, Show } from 'solid-js';
import type { FieldErrors, SaveOutcome } from '@/shared/form/form.types';
import { useForm } from '@/shared/form/useForm.hooks';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import styles from './PersonForm.module.css';

type Field = 'name' | 'municipality';

type Props = {
  /** La persona con lo que tiene hoy; sin esto, se agrega una nueva (con «Administrador»). */
  value?: PersonEdit;
  /** Cómo se llama el rol aquí («Municipio»). */
  roleLabel: string;
  /** Persona protegida (tú, o quien te dio acceso): se ve si es admin, pero no se cambia. */
  adminLocked?: boolean;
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

/** Agregar o editar a una persona de Configuración → Personas: su nombre, su rol y si administra. No sabe dónde se muestra. */
export default function PersonForm(props: Props) {
  const [name, setName] = createSignal(props.value?.name ?? '');
  const [municipality, setMunicipality] = createSignal(
    props.value?.municipality ?? '',
  );
  const [isAdmin, setIsAdmin] = createSignal(props.value?.isAdmin ?? false);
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
      // Al editar, solo se manda si cambió: el servidor rechaza tocar a una persona protegida.
      ...(!props.value ||
      (!props.adminLocked && isAdmin() !== props.value.isAdmin)
        ? { isAdmin: isAdmin() }
        : {}),
    });
    if (saved) props.onSaved();
  }

  const field = (
    key: Field,
    value: () => string,
    set: (value: string) => void,
    max: number,
  ) => (
    <FieldInput
      ref={form.ref(key)}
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
      <Group>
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
      </Group>
      <Group
        hint={
          props.adminLocked
            ? 'No puedes cambiar el acceso de esta persona.'
            : 'Puede agregar y quitar personas, salvo a quien le dio acceso.'
        }
      >
        <FieldRow label="Administrador">
          <input
            type="checkbox"
            class={styles.check}
            checked={isAdmin()}
            disabled={props.adminLocked}
            onChange={(event) => setIsAdmin(event.currentTarget.checked)}
          />
        </FieldRow>
      </Group>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel={props.value ? 'Guardar' : 'Agregar'}
        onSubmit={() => void submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
