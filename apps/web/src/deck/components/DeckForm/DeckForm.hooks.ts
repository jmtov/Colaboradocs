import { useReview } from '@colaboradocs/review-ui';
import { createResource, createSignal } from 'solid-js';
import { parseDeck } from '@/deck/DeckEditorPage/features/deck/storage.utils';
import { useForm } from '@/shared/form/useForm.hooks';
import { deckEditPath, navigate } from '@/shared/router/router';
import { idFromTitle, idProblem } from '@/shared/utils/id.utils';
import { blankDeck, type DeckField, deckFormErrors } from './DeckForm.utils';

/**
 * Estado del formulario «Nueva presentación»: título, id y tema (o un JSON para partir de él). Crea la
 * presentación con una portada y abre el editor; un JSON importado queda como borrador, sin publicar.
 * `onSaved` cierra lo que lo contiene.
 */
export function useDeckForm({
  onSaved,
  labelId,
}: {
  onSaved: () => void;
  /** La etiqueta con que nace (solo admins etiquetan; quien llama no la pasa si no lo es). */
  labelId?: string;
}) {
  const review = useReview();
  const [themes] = createResource(() => review.fetchThemes().catch(() => []));
  const [existing] = createResource(() => review.fetchDecks().catch(() => []));
  const [title, setTitle] = createSignal('');
  const [typedId, setTypedId] = createSignal<string | null>(null);
  const [typedTheme, setTypedTheme] = createSignal<string>();
  const [imported, setImported] = createSignal<
    { name: string } & ReturnType<typeof parseDeck>
  >();
  // Un archivo que no sirve: no es un fallo de un campo ni del guardado, sino de lo que se subió.
  const [fileError, setFileError] = createSignal('');

  const id = () => typedId() ?? idFromTitle(title());
  const themeId = () =>
    typedTheme() ?? imported()?.theme ?? themes()?.[0]?.id ?? '';
  const exists = () => (existing() ?? []).some((deck) => deck.id === id());
  const liveIdProblem = () =>
    idProblem(id(), exists(), 'Ya hay una presentación con ese id.');

  const form = useForm<{ title: string; id: string }, DeckField>({
    fields: ['title', 'id', 'theme'],
    validate: (values) =>
      deckFormErrors({ ...values, themeId: themeId(), exists: exists() }),
    fallbackMessage: 'No se pudo crear la presentación.',
    save: async (values) => {
      try {
        await review.putDeck(
          blankDeck(values.id, values.title.trim(), themeId()),
        );
        // La etiqueta es un extra: si falla, la presentación igual quedó creada.
        if (labelId) {
          await review
            .putDeckLabels(values.id, [labelId])
            .catch(() => undefined);
        }
        const source = imported();
        if (source) {
          // Lo importado puede estar a medias: va como borrador y se valida al publicar.
          const { name: _name, ...deck } = source;
          await review.saveDeckDraft({
            ...deck,
            id: values.id,
            title: values.title.trim(),
            theme: themeId(),
          });
        }
        return { ok: true };
      } catch {
        return { ok: false };
      }
    },
  });

  async function onFile(file: File) {
    const deck = parseDeck(await file.text());
    if (!deck) {
      setFileError('El archivo no es un deck válido (versión 1).');
      return;
    }
    setFileError('');
    setImported({ ...deck, name: file.name });
    if (!title()) setTitle(deck.title);
  }

  async function submit() {
    if (await form.submit({ title: title(), id: id() })) {
      onSaved();
      navigate(deckEditPath(id()));
    }
  }

  return {
    form,
    themes,
    title,
    setTitle,
    id,
    setId: setTypedId,
    themeId,
    setThemeId: setTypedTheme,
    idError: () => form.errors().id ?? liveIdProblem(),
    imported,
    onFile,
    clearImport: () => {
      setImported(undefined);
      setFileError('');
    },
    fileError,
    submit,
  };
}
