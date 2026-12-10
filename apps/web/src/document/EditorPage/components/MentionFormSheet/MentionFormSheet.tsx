import type { SheetLayerProps } from '@colaboradocs/review-ui';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import MentionForm from '../MentionForm/MentionForm';
import type {
  MentionFormProps,
  MentionValue,
} from '../MentionForm/MentionForm.types';

/** Resuelve con la persona elegida y cómo se escribe en el texto, con `remove` si se quita la mención; sin resultado si se cancela. */
export type MentionResult = MentionValue | { remove: true };

type Props = SheetLayerProps<MentionResult> &
  Pick<MentionFormProps, 'people' | 'selected' | 'current'>;

/** El formulario de una mención en una hoja inferior. */
export default function MentionFormSheet(props: Props) {
  let picked: MentionValue | undefined;

  return (
    <FormSheet
      open={props.open}
      kicker="Texto"
      title={
        props.current !== undefined
          ? 'Editar la mención'
          : 'Mencionar a una persona'
      }
      onClose={props.onClose}
    >
      <MentionForm
        people={props.people}
        selected={props.selected}
        current={props.current}
        // La hoja resuelve con lo elegido: guardarlo aquí es solo recordarlo hasta que el formulario avise que terminó.
        onSubmit={async (value) => {
          picked = value;
          return { ok: true };
        }}
        onSaved={() => props.close(picked)}
        onRemove={() => props.close({ remove: true })}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
