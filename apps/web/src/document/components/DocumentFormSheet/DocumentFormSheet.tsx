import type { SheetLayerProps } from '@colaboradocs/review-ui';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import DocumentForm from '../DocumentForm/DocumentForm';

/** Crear un documento desde cero (lo que puede hacer cualquier persona; subir archivos es de admins), en una hoja inferior. */
export default function DocumentFormSheet(
  props: SheetLayerProps & { labelId?: string },
) {
  return (
    <FormSheet
      open={props.open}
      kicker="Documentos"
      title="Nuevo documento"
      onClose={props.onClose}
    >
      <DocumentForm
        labelId={props.labelId}
        onSaved={props.close}
        onCancel={props.close}
      />
    </FormSheet>
  );
}
