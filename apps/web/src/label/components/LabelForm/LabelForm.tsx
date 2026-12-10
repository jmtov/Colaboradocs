import { type CatalogLabel, MAX_LABEL_LENGTH } from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import type { SaveOutcome } from '@/shared/form/form.types';
import { useForm } from '@/shared/form/useForm.hooks';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { useLabelGroups } from '../../hooks/useLabelGroups.hooks';
import { type LabelFormValue, labelFormErrors } from '../../label.utils';

type Props = {
  /** La etiqueta que se edita; sin esto, se crea una nueva. */
  label?: CatalogLabel;
  /** Al crear, el grupo con el que empieza (el de la sección donde se pulsó). */
  defaultGroupId?: string | null;
  /** Guarda; dice si salió bien o por qué no. */
  onSubmit: (value: LabelFormValue) => Promise<SaveOutcome>;
  /** Ya se guardó: quien aloja el formulario decide qué hacer (cerrar la hoja, volver…). */
  onSaved: () => void;
  onCancel: () => void;
};

/** Crear o editar una etiqueta: su nombre y su grupo. No sabe dónde se muestra. */
export default function LabelForm(props: Props) {
  const groups = useLabelGroups();
  const [name, setName] = createSignal(props.label?.name ?? '');
  const [groupId, setGroupId] = createSignal(
    props.label?.groupId ?? props.defaultGroupId ?? '',
  );
  const form = useForm<LabelFormValue, 'name'>({
    fields: ['name'],
    validate: labelFormErrors,
    save: props.onSubmit,
    fallbackMessage: 'No se pudo guardar la etiqueta.',
  });

  async function submit() {
    const saved = await form.submit({
      name: name().trim(),
      groupId: groupId() || null,
    });
    if (saved) props.onSaved();
  }

  return (
    <>
      <FieldGroup hint="Al cambiarla, cambia en todo lo que la lleva: tareas, documentos y presentaciones.">
        <FieldRow label="Nombre" error={form.errors().name}>
          <input
            ref={form.ref('name')}
            class={fieldStyles.input}
            value={name()}
            maxLength={MAX_LABEL_LENGTH}
            placeholder="Una línea de trabajo, un proyecto…"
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
          label="Grupo"
          kicker="Etiquetas"
          placeholder="Sin grupo"
          selection="single"
          items={groups.items()}
          value={groupId() ? [groupId()] : []}
          onChange={(ids) => setGroupId(ids[0] ?? '')}
          sheet={{
            noneLabel: 'Sin grupo',
            searchLabel: 'Buscar grupos',
            create: { label: 'Nuevo grupo', run: groups.create },
            manage: {
              edit: groups.rename,
              remove: async (id) => {
                const removed = await groups.remove(id);
                // Si era el grupo elegido, la etiqueta se queda sin grupo.
                if (removed && groupId() === id) setGroupId('');
                return removed;
              },
            },
          }}
        />
      </FieldGroup>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel={props.label ? 'Guardar' : 'Crear etiqueta'}
        onSubmit={() => void submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
