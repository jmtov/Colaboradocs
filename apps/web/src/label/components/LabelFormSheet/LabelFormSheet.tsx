import type { CatalogLabel } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import type { SaveOutcome } from '@/shared/form/form.types';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import type { LabelFormValue } from '../../label.utils';
import LabelForm from '../LabelForm/LabelForm';

type Props = SheetLayerProps<true> & {
  /** La etiqueta que se edita; sin esto, se crea una nueva. */
  label?: CatalogLabel;
  /** Al crear, el grupo con el que empieza. */
  defaultGroupId?: string | null;
  onSave: (value: LabelFormValue) => Promise<SaveOutcome>;
};

/** El formulario de la etiqueta en una hoja inferior. Resuelve con `true` si se guardó; sin resultado si se cancela. */
export default function LabelFormSheet(props: Props) {
  return (
    <FormSheet
      open={props.open}
      kicker="Etiquetas"
      title={props.label ? 'Editar la etiqueta' : 'Nueva etiqueta'}
      onClose={props.onClose}
    >
      <LabelForm
        label={props.label}
        defaultGroupId={props.defaultGroupId}
        onSubmit={props.onSave}
        onSaved={() => props.close(true)}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
