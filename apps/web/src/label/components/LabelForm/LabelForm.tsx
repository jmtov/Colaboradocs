import {
  type CatalogLabel,
  LABEL_COLORS,
  type LabelColorId,
  type LabelRole,
  MAX_LABEL_DESCRIPTION_LENGTH,
  MAX_LABEL_LENGTH,
} from '@colaboradocs/review-core';
import { createSignal, For, Show } from 'solid-js';
import type { SaveOutcome } from '@/shared/form/form.types';
import { useForm } from '@/shared/form/useForm.hooks';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';
import { useLabelGroups } from '../../hooks/useLabelGroups.hooks';
import { LABEL_ICONS } from '../../label.constants';
import {
  type AssignmentsFormValue,
  type LabelFormFields,
  type LabelFormValue,
  labelFormErrors,
} from '../../label.utils';
import styles from './LabelForm.module.css';

type Props = {
  /** La etiqueta que se edita; sin esto, se crea una nueva. */
  label?: CatalogLabel;
  /** Al crear, el grupo con el que empieza (el de la sección donde se pulsó). */
  defaultGroupId?: string | null;
  /** Qué campos se ven según lo que puede quien edita; sin esto, nombre y grupo (crear una etiqueta). */
  fields?: LabelFormFields;
  /** Los roles de etiqueta y las personas que se pueden elegir (para «Responsables»). */
  roles?: LabelRole[];
  people?: SelectItem[];
  /** Quién tiene hoy cada rol (id del rol → ids de personas). */
  assignments?: AssignmentsFormValue;
  /** Guarda; dice si salió bien o por qué no. */
  onSubmit: (value: LabelFormValue) => Promise<SaveOutcome>;
  /** Ya se guardó: quien aloja el formulario decide qué hacer (cerrar la hoja, volver…). */
  onSaved: () => void;
  onCancel: () => void;
};

/** Crear o editar una etiqueta: nombre y grupo, descripción y responsables; cada quien ve los campos que puede cambiar. No sabe dónde se muestra. */
export default function LabelForm(props: Props) {
  const groups = useLabelGroups();
  const fields = (): LabelFormFields =>
    props.fields ?? { name: true, description: false, assignments: false };
  const iconItems: SelectItem[] = Object.entries(LABEL_ICONS).map(
    ([id, entry]) => ({ id, title: entry.name, icon: entry.icon }),
  );
  const colorItems: SelectItem[] = LABEL_COLORS.map((item) => ({
    id: item.id,
    title: item.name,
    leading: () => <span class={styles.swatch} data-label-color={item.id} />,
  }));
  /** Lo que explica el grupo de campos, según cuáles ve quien edita. */
  const hint = () => {
    const shared =
      'La descripción la ve cualquier persona en la página de la etiqueta; vacía, se quita.';
    const renamed =
      'Al cambiar el nombre o el grupo, cambia en todo lo que la lleva: tareas, documentos y presentaciones.';
    if (fields().name && fields().description) return `${renamed} ${shared}`;
    return fields().name ? renamed : shared;
  };
  const [description, setDescription] = createSignal(
    props.label?.description ?? '',
  );
  const [icon, setIcon] = createSignal<string | null>(
    props.label?.icon ?? null,
  );
  const [color, setColor] = createSignal<LabelColorId | null>(
    props.label?.color ?? null,
  );
  const [assignments, setAssignments] = createSignal<AssignmentsFormValue>(
    props.assignments ?? {},
  );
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
      description: description(),
      icon: icon(),
      color: color(),
      assignments: assignments(),
    });
    if (saved) props.onSaved();
  }

  return (
    <>
      <Show when={fields().name || fields().description}>
        <FieldGroup hint={hint()}>
          <Show when={fields().name}>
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
          </Show>
          <Show when={fields().description}>
            <FieldRow label="Descripción">
              <textarea
                class={`${fieldStyles.input} ${styles.description}`}
                rows={1}
                value={description()}
                maxLength={MAX_LABEL_DESCRIPTION_LENGTH}
                placeholder="De qué trata"
                onInput={(event) => setDescription(event.currentTarget.value)}
              />
            </FieldRow>
            <ItemSelectField
              label="Icono"
              kicker="Etiquetas"
              placeholder="Sin icono"
              selection="single"
              items={iconItems}
              showLeading
              value={icon() ? [icon() as string] : []}
              onChange={(ids) => setIcon(ids[0] ?? null)}
              sheet={{ noneLabel: 'Sin icono', searchLabel: 'Buscar iconos' }}
            />
            <ItemSelectField
              label="Color"
              kicker="Etiquetas"
              placeholder="Sin color"
              selection="single"
              items={colorItems}
              showLeading
              value={color() ? [color() as string] : []}
              onChange={(ids) => setColor((ids[0] as LabelColorId) ?? null)}
              sheet={{ noneLabel: 'Sin color' }}
            />
          </Show>
        </FieldGroup>
      </Show>
      <Show when={fields().assignments}>
        <FieldGroup
          title="Responsables"
          hint="Cada rol puede llevar varias personas, y una persona puede tener roles distintos en etiquetas distintas."
        >
          <For each={props.roles ?? []}>
            {(role) => (
              <ItemSelectField
                label={role.name}
                kicker="Responsables"
                placeholder="Nadie"
                selection="multiple"
                items={props.people ?? []}
                value={assignments()[role.id] ?? []}
                onChange={(ids) =>
                  setAssignments((current) => ({ ...current, [role.id]: ids }))
                }
                sheet={{ searchLabel: 'Buscar personas' }}
              />
            )}
          </For>
        </FieldGroup>
      </Show>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel={props.label ? 'Guardar' : 'Crear etiqueta'}
        onSubmit={() => void submit()}
        onCancel={props.onCancel}
      />
    </>
  );
}
