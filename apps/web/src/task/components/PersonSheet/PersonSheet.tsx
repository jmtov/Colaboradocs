import type { PersonRef, Task } from '@colaboradocs/review-core';
import { type SheetLayerProps, useReview } from '@colaboradocs/review-ui';
import { Sheet } from '@enrique/ui';
import { createResource, For, Show } from 'solid-js';
import LabelBadge from '@/label/components/LabelBadge/LabelBadge';
import { labelPath, navigate } from '@/shared/router/router';
import Avatar from '@/shared/ui/Avatar/Avatar';
import SectionTitle from '@/shared/ui/SectionTitle/SectionTitle';
import styles from './PersonSheet.module.css';

/** Lo que la hoja muestra de una persona (lo que ya se sabe; el resto lo pide la hoja). */
export type PersonInfo = PersonRef;

/** Quien tiene una tarea, como persona. */
export function assigneeOf(task: Task): PersonInfo {
  return {
    id: task.assigneeId,
    name: task.assigneeName ?? '',
    municipality: task.assigneeMunicipality,
    avatarAt: task.assigneeAvatarAt,
  };
}

type Props = SheetLayerProps<undefined> & {
  person: PersonInfo;
};

/**
 * La hoja de una persona, la misma en toda la app: su imagen, su nombre, su rol y las etiquetas donde
 * tiene un rol. Lo que ya se sabe sale al instante; las etiquetas se piden por su id (sin id, no hay).
 */
export default function PersonSheet(props: Props) {
  const review = useReview();
  const [profile] = createResource(
    () => props.person.id,
    async (id) => {
      try {
        return await review.fetchPerson(id);
      } catch {
        return null;
      }
    },
  );
  const name = () => props.person.name;
  const role = () => profile()?.municipality ?? props.person.municipality;
  const avatar = () =>
    review.peopleAvatars.urlFor(
      props.person.id,
      profile()?.avatarAt ?? props.person.avatarAt,
    );

  function openLabel(id: string) {
    props.close();
    navigate(labelPath(id));
  }

  return (
    <Sheet
      open={props.open}
      title={name()}
      subtitle="Persona"
      titleHidden
      onClose={props.onClose}
      closeButton
      autofocus={false}
    >
      <div class={styles.content}>
        <div class={styles.card}>
          <Avatar name={name()} src={avatar()} size="lg" />
          <div class={styles.text}>
            <span class={styles.name}>{name()}</span>
            <span class={styles.role}>
              <Show
                when={role()}
                fallback={`Sin ${review.role.label.toLowerCase()} registrado`}
              >
                {(value) => review.role.format(value())}
              </Show>
            </span>
          </div>
        </div>
        <Show when={profile()?.labels.length}>
          <section class={styles.labels}>
            <SectionTitle as="h3">Etiquetas</SectionTitle>
            <ul class={styles.list}>
              <For each={profile()?.labels}>
                {(label) => (
                  <li>
                    <button
                      type="button"
                      data-flat
                      class={styles.label}
                      onClick={() => openLabel(label.id)}
                    >
                      <LabelBadge icon={label.icon} color={label.color} />
                      <span class={styles.labelText}>
                        <span class={styles.labelName}>{label.name}</span>
                        <span class={styles.labelRole}>
                          {label.roles.join(', ')}
                        </span>
                      </span>
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </section>
        </Show>
      </div>
    </Sheet>
  );
}
