import {
  type SheetLayerProps,
  useOverlay,
  useReview,
} from '@colaboradocs/review-ui';
import { Avatar, Sheet } from '@enrique/ui';
import { For, onMount, Show } from 'solid-js';
import { usePresence } from '@/shared/presence/presence.hooks';
import type { Present } from '@/shared/presence/presence.types';
import { documentPath, navigate } from '@/shared/router/router';
import styles from './PresenceSheet.module.css';

/** Todos los conectados y qué documento tiene abierto cada quien. */
export default function PresenceSheet(
  props: SheetLayerProps<undefined> & { documentId?: string },
) {
  const presence = usePresence();
  const review = useReview();
  const overlay = useOverlay();
  onMount(presence.loadPlaces);

  const people = () =>
    props.documentId
      ? presence.inDocument(props.documentId)
      : presence.everyone();

  /** El detalle de la persona, encima de esta hoja: al cerrarlo se vuelve a la lista. */
  function openPerson(person: Present) {
    const sheet = review.personSheet;
    if (!sheet) return;
    const { id, name, avatarAt } = person;
    void overlay.sheet(sheet, {
      person: { id, name, municipality: null, avatarAt },
    });
  }

  function open(id: string) {
    props.close();
    navigate(documentPath(id));
  }

  return (
    <Sheet
      open={props.open}
      title={props.documentId ? 'Viendo este documento' : 'Conectados'}
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <ul class={styles.list}>
        <For each={people()}>
          {(person) => (
            <li class={styles.person}>
              <button
                type="button"
                class={styles.face}
                aria-label={`Ver a ${person.name}`}
                aria-haspopup="dialog"
                onClick={() => openPerson(person)}
              >
                <Avatar name={person.name} src={person.photo} size="md" />
              </button>
              <button
                type="button"
                class={styles.name}
                aria-haspopup="dialog"
                onClick={() => openPerson(person)}
              >
                {person.name}
              </button>
              {/* En la lista de un documento sobra decir dónde están. */}
              <Show when={!props.documentId}>
                <div class={styles.documents}>
                  <For
                    each={person.places}
                    fallback={<span>Sin documento abierto</span>}
                  >
                    {(place) => (
                      <Show
                        when={place.title}
                        fallback={<span>En otro documento</span>}
                      >
                        {(title) => (
                          <button
                            type="button"
                            class={styles.document}
                            onClick={() => open(place.id)}
                          >
                            {title()}
                          </button>
                        )}
                      </Show>
                    )}
                  </For>
                </div>
              </Show>
            </li>
          )}
        </For>
      </ul>
    </Sheet>
  );
}
