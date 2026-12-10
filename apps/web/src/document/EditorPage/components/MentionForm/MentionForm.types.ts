import type { ReviewerLabel } from '@colaboradocs/review-core';
import type { SaveOutcome } from '@/shared/form/form.types';

/** Lo que guarda el formulario: la persona (su nombre registrado) y cómo se escribe en el texto. */
export type MentionValue = { name: string; text: string };

export type MentionFormProps = {
  people: (ReviewerLabel & { id?: string })[];
  /** El texto seleccionado al mencionar: es como se escribirá, sea quien sea la persona. */
  selected?: string;
  /** Si se edita una mención que ya está en el texto: a quién apunta ahora. */
  current?: string;
  /** Guarda la mención; dice si salió bien o por qué no. */
  onSubmit: (value: MentionValue) => Promise<SaveOutcome>;
  /** Ya se guardó: quien aloja el formulario decide qué hacer. */
  onSaved: () => void;
  /** Al editar, quitar la mención (el texto se queda como está). */
  onRemove: () => void;
  onCancel: () => void;
};
