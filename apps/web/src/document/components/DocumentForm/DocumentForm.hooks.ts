import type { DocumentKind } from '@colaboradocs/review-core';
import { useReview } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { useForm } from '@/shared/form/useForm.hooks';
import { editPath, navigate } from '@/shared/router/router';
import { idFromTitle, idProblem } from '@/shared/utils/id.utils';
import {
  blankDocument,
  type DocumentField,
  documentFormErrors,
} from './DocumentForm.utils';

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Estado del formulario «Crear desde cero»: pide título e id, guarda un borrador con una sección y abre el editor.
 * Nada se publica hasta que se publique desde el editor. `onSaved` cierra lo que lo contiene.
 */
export function useDocumentForm({
  onSaved,
  labelId,
}: {
  onSaved: () => void;
  labelId?: string;
}) {
  const review = useReview();
  const [title, setTitle] = createSignal('');
  const [type, setType] = createSignal<DocumentKind>('other');
  // Mientras no se toque el id a mano, sigue al título.
  const [typedId, setTypedId] = createSignal<string | null>(null);

  const id = () => typedId() ?? idFromTitle(title());
  const exists = () =>
    (review.documents() ?? []).some((document) => document.id === id());
  /** El problema del id, a la vista mientras se escribe (no hace falta esperar a guardar). */
  const liveIdProblem = () =>
    idProblem(id(), exists(), 'Ya hay un documento con ese id.');

  const form = useForm<{ title: string; id: string }, DocumentField>({
    fields: ['title', 'id'],
    validate: (values) => documentFormErrors({ ...values, exists: exists() }),
    fallbackMessage: 'No se pudo crear el documento.',
    save: async (values) => {
      const result = await review.saveDraft(
        blankDocument(values.id, values.title.trim(), today(), type()),
        0,
        labelId ? [labelId] : undefined,
      );
      return result.ok ? { ok: true } : { ok: false, message: result.message };
    },
  });

  async function submit() {
    if (await form.submit({ title: title(), id: id() })) {
      onSaved();
      navigate(editPath(id()));
    }
  }

  return {
    form,
    title,
    setTitle,
    type,
    setType,
    id,
    setId: setTypedId,
    idError: () => form.errors().id ?? liveIdProblem(),
    submit,
  };
}
