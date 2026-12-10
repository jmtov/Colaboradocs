import type { LabelGroup } from '@colaboradocs/review-core';
import type { SheetLayerProps } from '@colaboradocs/review-ui';
import type { SaveOutcome } from '@/shared/form/form.types';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import LabelGroupForm from '../LabelGroupForm/LabelGroupForm';

type Props = SheetLayerProps<true> & {
  /** El grupo que se renombra; sin esto, se crea uno nuevo. */
  group?: LabelGroup;
  onSave: (name: string) => Promise<SaveOutcome>;
};

/** El formulario del grupo en una hoja inferior. Resuelve con `true` si se guardó; sin resultado si se cancela. */
export default function LabelGroupFormSheet(props: Props) {
  return (
    <FormSheet
      open={props.open}
      kicker="Etiquetas"
      title={props.group ? 'Renombrar el grupo' : 'Nuevo grupo'}
      onClose={props.onClose}
    >
      <LabelGroupForm
        group={props.group}
        onSubmit={props.onSave}
        onSaved={() => props.close(true)}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
