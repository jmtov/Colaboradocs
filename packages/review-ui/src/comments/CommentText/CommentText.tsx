import { type ReviewerLabel, splitMentions } from '@colaboradocs/review-core';
import { createMemo, createSignal, For, Show } from 'solid-js';
import PersonCard from '../../PersonCard/PersonCard';
import styles from './CommentText.module.css';

type Props = {
  text: string;
  /** Las personas cuyas «@» se reconocen. */
  people: ReviewerLabel[];
  /** Al tocar una mención; sin esto, se abre una tarjeta en línea. */
  onPerson?: (person: ReviewerLabel) => void;
};

/** Texto de un comentario; las «@personas» se tocan y abren su tarjeta. */
export default function CommentText(props: Props) {
  const [openName, setOpenName] = createSignal<string | null>(null);
  const segments = createMemo(() => splitMentions(props.text, props.people));
  const opened = createMemo(() => {
    const name = openName();
    if (name === null) return undefined;
    return props.people.find((person) => person.name.toLowerCase() === name);
  });

  function toggle(person: ReviewerLabel) {
    if (props.onPerson) return props.onPerson(person);
    const name = person.name.toLowerCase();
    setOpenName(openName() === name ? null : name);
  }

  return (
    <>
      <p class={styles.text}>
        <For each={segments()}>
          {(segment) =>
            segment.kind === 'mention' ? (
              <button
                type="button"
                class={styles.mention}
                aria-expanded={openName() === segment.person.name.toLowerCase()}
                onClick={() => toggle(segment.person)}
              >
                {segment.text}
              </button>
            ) : (
              segment.text
            )
          }
        </For>
      </p>
      <Show when={opened()}>
        {(person) => (
          <PersonCard
            name={person().name}
            municipality={person().municipality}
          />
        )}
      </Show>
    </>
  );
}
