import type { CatalogLabel, LabelRole } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import type { SaveOutcome } from '@/shared/form/form.types';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';
import type {
  AssignmentsFormValue,
  LabelFormFields,
  LabelFormValue,
} from '../../label.utils';
import LabelForm from '../LabelForm/LabelForm';

type Props = SheetLayerProps<true> & {
  /** La etiqueta que se edita; sin esto, se crea una nueva. */
  label?: CatalogLabel;
  /** Al crear, el grupo con el que empieza. */
  defaultGroupId?: string | null;
  /** Qué campos se ven según lo que puede quien edita (ver `LabelForm`). */
  fields?: LabelFormFields;
  roles?: LabelRole[];
  people?: SelectItem[];
  assignments?: AssignmentsFormValue;
  onSave: (value: LabelFormValue) => Promise<SaveOutcome>;
};

/** El formulario de la etiqueta en una hoja inferior. Resuelve con `true` si se guardó; sin resultado si se cancela. */
export default function LabelFormSheet(props: Props) {
  return (
    <FormSheet
      open={props.open}
      kicker="Etiquetas"
      title={props.label ? 'Editar la etiqueta' : 'Nueva etiqueta'}
      tall={props.fields?.assignments}
      onClose={props.onClose}
    >
      <LabelForm
        label={props.label}
        defaultGroupId={props.defaultGroupId}
        fields={props.fields}
        roles={props.roles}
        people={props.people}
        assignments={props.assignments}
        onSubmit={props.onSave}
        onSaved={() => props.close(true)}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
