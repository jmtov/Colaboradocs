import {
  LABEL_PERMISSIONS,
  type LabelPermission,
  type LabelRole,
  MAX_LABEL_ROLE_LENGTH,
} from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import type { SaveOutcome } from '@/shared/form/form.types';
import { useForm } from '@/shared/form/useForm.hooks';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import {
  LABEL_PERMISSION_ITEMS,
  type LabelRoleFormValue,
  roleFormErrors,
} from '../../label.utils';

type Props = {
  /** El rol que se edita; sin esto, se crea uno nuevo. */
  role?: LabelRole;
  /** Guarda; dice si salió bien o por qué no. */
  onSubmit: (value: LabelRoleFormValue) => Promise<SaveOutcome>;
  onSaved: () => void;
  onCancel: () => void;
};

const isLabelPermission = (id: string): id is LabelPermission =>
  LABEL_PERMISSIONS.some((permission) => permission === id);

/** Crear o editar un rol de etiqueta: su nombre y lo que puede hacer dentro de una etiqueta. No sabe dónde se muestra. */
export default function LabelRoleForm(props: Props) {
  const [name, setName] = createSignal(props.role?.name ?? '');
  const [permissions, setPermissions] = createSignal<LabelPermission[]>(
    props.role?.permissions ?? [],
  );
  const form = useForm<LabelRoleFormValue, 'name'>({
    fields: ['name'],
    validate: roleFormErrors,
    save: props.onSubmit,
    fallbackMessage: 'No se pudo guardar el rol.',
  });

  async function submit() {
    const saved = await form.submit({
      name: name().trim(),
      permissions: permissions(),
    });
    if (saved) props.onSaved();
  }

  return (
    <>
      <FieldGroup hint="Un rol dice qué puede hacer una persona dentro de las etiquetas donde lo tiene. Sin permisos, solo figura como responsable.">
        <FieldRow label="Nombre" error={form.errors().name}>
          <input
            ref={form.ref('name')}
            class={fieldStyles.input}
            value={name()}
            maxLength={MAX_LABEL_ROLE_LENGTH}
            placeholder="Responsable, apoyo…"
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
        <ItemSelectField
          label="Puede"
          kicker="Roles"
          placeholder="Nada: solo figura"
          selection="multiple"
          items={LABEL_PERMISSION_ITEMS}
          value={permissions()}
          onChange={(ids) => setPermissions(ids.filter(isLabelPermission))}
        />
      </FieldGroup>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel={props.role ? 'Guardar' : 'Crear rol'}
        onSubmit={() => void submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
