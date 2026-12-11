import type { EditPersonSheetProps } from '@colaboradocs/review-ui';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import PersonForm from '../PersonForm/PersonForm';

/** El formulario de la persona (Accesos) en una hoja inferior. Resuelve con `true` si se guardó; sin resultado si se cancela. */
export default function PersonFormSheet(props: EditPersonSheetProps) {
  return (
    <FormSheet
      open={props.open}
      kicker="Accesos"
      title={`Editar a ${props.person.name}`}
      onClose={props.onClose}
    >
      <PersonForm
        value={{
          name: props.person.name,
          municipality: props.person.municipality ?? '',
        }}
        roleLabel={props.roleLabel}
        onSubmit={props.onSave}
        onSaved={() => props.close(true)}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
