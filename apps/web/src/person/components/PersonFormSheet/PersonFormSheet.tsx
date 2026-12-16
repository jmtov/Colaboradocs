import type { PersonSheetProps } from '@colaboradocs/review-ui';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import PersonForm from '../PersonForm/PersonForm';

/** El formulario de la persona (Personas, para agregar o editar) en una hoja inferior. Resuelve con `true` si se guardó; sin resultado si se cancela. */
export default function PersonFormSheet(props: PersonSheetProps) {
  return (
    <FormSheet
      open={props.open}
      kicker="Personas"
      title={props.person ? `Editar a ${props.person.name}` : 'Agregar persona'}
      onClose={props.onClose}
    >
      <PersonForm
        value={
          props.person && {
            name: props.person.name,
            municipality: props.person.municipality ?? '',
            isAdmin: props.person.isAdmin,
          }
        }
        roleLabel={props.roleLabel}
        adminLocked={props.person?.locked}
        onSubmit={props.onSave}
        onSaved={() => props.close(true)}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
