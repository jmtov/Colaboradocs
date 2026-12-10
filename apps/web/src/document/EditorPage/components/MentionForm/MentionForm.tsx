import { Button } from '@colaboradocs/review-ui';
import TrashIcon from 'lucide-solid/icons/trash';
import { createSignal, Show } from 'solid-js';
import { usePersonAvatar } from '@/person/person.hooks';
import { namedPersonItems } from '@/person/person.utils';
import type { FieldErrors } from '@/shared/form/form.types';
import { useForm } from '@/shared/form/useForm.hooks';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { MAX_PERSON_TEXT } from '../../people.constants';
import styles from './MentionForm.module.css';
import type { MentionFormProps } from './MentionForm.types';

type Field = 'person' | 'text';

/**
 * Mencionar a una persona del espacio (su nombre en el texto abre su tarjeta) o, con `current`, cambiar a quién
 * apunta una mención que ya está, o quitarla. No sabe dónde se muestra.
 */
export default function MentionForm(props: MentionFormProps) {
  const avatarOf = usePersonAvatar();
  const editing = () => props.current !== undefined;
  const [person, setPerson] = createSignal(props.current ?? '');
  const [text, setText] = createSignal(props.selected ?? '');

  const form = useForm<{ person: string; text: string }, Field>({
    fields: ['person', 'text'],
    validate: (values): FieldErrors<Field> => ({
      ...(values.person === '' ? { person: 'Elige a la persona.' } : {}),
      ...(values.person !== '' && !editing() && values.text.trim() === ''
        ? { text: 'Escribe cómo se verá en el texto.' }
        : {}),
    }),
    save: (values) =>
      props.onSubmit({ name: values.person, text: values.text.trim() }),
    fallbackMessage: 'No se pudo guardar la mención.',
  });

  async function submit() {
    if (await form.submit({ person: person(), text: text() })) props.onSaved();
  }

  return (
    <>
      <p class={styles.hint}>
        <Show
          when={editing()}
          fallback="La persona queda escrita en el texto y, al tocarla, se abre su tarjeta con el municipio."
        >
          Elige a quién apunta este nombre, o quita la mención: el texto se
          queda como está.
        </Show>
      </p>
      <FieldGroup>
        <ItemSelectField
          label="Persona"
          kicker="Texto"
          placeholder="Elegir…"
          selection="single"
          items={namedPersonItems(props.people, {
            extra: props.current ? [props.current] : [],
            avatarOf,
          })}
          value={person() ? [person()] : []}
          error={form.errors().person}
          onChange={(ids) => {
            const name = ids[0] ?? '';
            setPerson(name);
            form.clear('person');
            // Sin un texto seleccionado, el nombre de la persona es lo que se escribe.
            if (!props.selected && name) setText(name);
          }}
          sheet={{ searchLabel: 'Buscar por nombre' }}
        />
      </FieldGroup>
      <Show when={person() && !editing()}>
        <FieldGroup
          title="En el texto"
          hint="Puedes acortarlo («Norberto Giraldo»): seguirá abriendo la tarjeta de esta persona."
        >
          <FieldRow label="Se escribe" error={form.errors().text}>
            <input
              ref={form.ref('text')}
              class={fieldStyles.input}
              value={text()}
              maxLength={MAX_PERSON_TEXT}
              aria-invalid={form.errors().text ? 'true' : undefined}
              onInput={(event) => {
                setText(event.currentTarget.value);
                form.clear('text');
              }}
            />
          </FieldRow>
        </FieldGroup>
      </Show>
      <FormError message={form.formError()} />
      <div class={styles.row}>
        <Show when={editing()}>
          <Button icon={TrashIcon} variant="danger" onClick={props.onRemove}>
            Quitar mención
          </Button>
        </Show>
        <span class={styles.gap} />
        <FormActions
          submitLabel={editing() ? 'Aplicar' : 'Insertar'}
          onSubmit={() => void submit()}
          onCancel={props.onCancel}
        />
      </div>
    </>
  );
}
