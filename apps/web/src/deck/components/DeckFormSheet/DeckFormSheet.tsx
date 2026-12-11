import type { SheetLayerProps } from '@colaboradocs/review-ui';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import DeckForm from '../DeckForm/DeckForm';

/** Crear una presentación (desde cero o subiendo un JSON) en una hoja inferior. */
export default function DeckFormSheet(
  props: SheetLayerProps & { labelId?: string },
) {
  return (
    <FormSheet
      open={props.open}
      kicker="Presentaciones"
      title="Nueva presentación"
      onClose={props.onClose}
    >
      <DeckForm
        labelId={props.labelId}
        onSaved={() => props.close()}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
