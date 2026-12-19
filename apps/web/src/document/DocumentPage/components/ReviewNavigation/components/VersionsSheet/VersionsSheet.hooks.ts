import { useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { createResource } from 'solid-js';
import PersonSheet from '@/task/components/PersonSheet/PersonSheet';

/** Las versiones del documento. La hoja se monta al abrirse, así que se piden al montarse. */
export function useVersionsSheet(options: { documentId: () => string }) {
  const review = useReview();
  const overlay = useOverlay();
  const [versions] = createResource(
    () => options.documentId(),
    (id) => review.fetchVersions(id),
  );

  /** La foto de quien publicó o reemplazó (sin ella, sus iniciales). */
  const avatarOf = (id: string | null, avatarAt: string | null | undefined) =>
    review.peopleAvatars.urlFor(id, avatarAt ?? null);

  /** Tocar a la persona: se abre su tarjeta. */
  function openPerson(person: {
    id: string | null;
    name: string;
    municipality: string | null;
    avatarAt?: string | null;
  }) {
    void overlay.sheet(PersonSheet, {
      person: { ...person, avatarAt: person.avatarAt ?? null },
    });
  }

  return { versions, avatarOf, openPerson };
}
