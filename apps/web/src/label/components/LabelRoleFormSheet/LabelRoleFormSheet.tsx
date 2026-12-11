import type { LabelRole } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import type { SaveOutcome } from '@/shared/form/form.types';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import type { LabelRoleFormValue } from '../../label.utils';
import LabelRoleForm from '../LabelRoleForm/LabelRoleForm';

type Props = SheetLayerProps<true> & {
  /** El rol que se edita; sin esto, se crea uno nuevo. */
  role?: LabelRole;
  onSave: (value: LabelRoleFormValue) => Promise<SaveOutcome>;
};

/** El formulario del rol en una hoja inferior. Resuelve con `true` si se guardó; sin resultado si se cancela. */
export default function LabelRoleFormSheet(props: Props) {
  return (
    <FormSheet
      open={props.open}
      kicker="Etiquetas"
      title={props.role ? 'Editar el rol' : 'Nuevo rol'}
      onClose={props.onClose}
    >
      <LabelRoleForm
        role={props.role}
        onSubmit={props.onSave}
        onSaved={() => props.close(true)}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
