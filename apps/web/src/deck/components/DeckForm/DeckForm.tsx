import { Button } from '@colaboradocs/review-ui';
import CloseIcon from 'lucide-solid/icons/x';
import { Show } from 'solid-js';
import {
  FieldGroup,
  FieldRow,
  FieldTitle,
} from '@/shared/ui/FieldGroup/FieldGroup';
import fieldStyles from '@/shared/ui/FieldGroup/FieldInput.module.css';
import FilePicker from '@/shared/ui/FilePicker/FilePicker';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { useDeckForm } from './DeckForm.hooks';
import styles from './DeckForm.module.css';

type Props = {
  /** Ya se creó: quien aloja el formulario decide qué hacer (cerrar la hoja…); después se abre el editor. */
  onSaved: () => void;
  onCancel: () => void;
  /** Etiqueta con que nace la presentación. */
  labelId?: string;
};

/**
 * Una presentación nueva: crearla desde cero (título, id y tema) o subir un JSON y partir de él. En los dos casos se
 * abre el editor para seguir; nada se ve hasta que se publique. No sabe dónde se muestra.
 */
export default function DeckForm(props: Props) {
  const deck = useDeckForm({
    onSaved: props.onSaved,
    labelId: props.labelId,
  });
  const noThemes = () =>
    deck.themes() !== undefined && deck.themes()?.length === 0;

  return (
    <>
      <FieldGroup
        title={
          deck.imported() ? 'Datos de la presentación' : 'Crear presentación'
        }
        hint={
          deck.imported()
            ? undefined
            : 'Se abre el editor. Nadie ve los cambios hasta que publiques.'
        }
      >
        <FieldRow label="Título" error={deck.form.errors().title}>
          <input
            ref={deck.form.ref('title')}
            class={fieldStyles.input}
            value={deck.title()}
            maxLength={200}
            aria-invalid={deck.form.errors().title ? 'true' : undefined}
            onInput={(event) => {
              deck.setTitle(event.currentTarget.value);
              deck.form.clear('title');
            }}
          />
        </FieldRow>
        <FieldRow label="Id (va en la URL: /p/…)" error={deck.idError()}>
          <input
            ref={deck.form.ref('id')}
            class={fieldStyles.input}
            value={deck.id()}
            maxLength={64}
            aria-invalid={deck.idError() ? 'true' : undefined}
            onInput={(event) => {
              deck.setId(event.currentTarget.value);
              deck.form.clear('id');
            }}
          />
        </FieldRow>
        <Show when={(deck.themes()?.length ?? 0) > 0}>
          <ItemSelectField
            label="Tema"
            kicker="Presentaciones"
            placeholder="Elegir…"
            selection="single"
            items={(deck.themes() ?? []).map((theme) => ({
              id: theme.id,
              title: theme.name,
            }))}
            value={deck.themeId() ? [deck.themeId()] : []}
            onChange={(ids) => {
              deck.setThemeId(ids[0] ?? '');
              deck.form.clear('theme');
            }}
          />
        </Show>
      </FieldGroup>
      <Show when={noThemes()}>
        <FormError message="No hay temas. Importa uno antes: npm run decks -- themes import-builtin" />
      </Show>
      <Show when={deck.imported()}>
        {(file) => (
          <p class={styles.hint}>
            {file().name}: {file().slides.length} slides. Queda como borrador:
            se valida al publicar.
          </p>
        )}
      </Show>
      <FormError message={deck.form.formError() || deck.fileError()} />
      <div class={styles.actions}>
        <Show when={deck.imported()}>
          <Button icon={CloseIcon} onClick={deck.clearImport}>
            Quitar archivo
          </Button>
        </Show>
        <FormActions
          submitLabel={deck.form.saving() ? 'Creando…' : 'Crear'}
          onSubmit={() => void deck.submit()}
          onCancel={props.onCancel}
        />
      </div>
      <Show when={!deck.imported()}>
        <FieldTitle>Subir presentación</FieldTitle>
        <FilePicker
          accept="application/json,.json"
          file={null}
          reading={false}
          hint="JSON de una presentación"
          onFile={(file) => void deck.onFile(file)}
        />
      </Show>
    </>
  );
}
