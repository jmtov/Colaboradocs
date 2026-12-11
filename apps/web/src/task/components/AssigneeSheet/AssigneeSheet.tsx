import type { Task } from '@colaboradocs/review-core';
import {
  BottomSheet,
  type SheetLayerProps,
  useReview,
} from '@colaboradocs/review-ui';
import { Show } from 'solid-js';
import Avatar from '@/shared/ui/Avatar/Avatar';
import styles from './AssigneeSheet.module.css';

/** Lo que la hoja muestra de una persona. */
export type PersonInfo = {
  id: string | null;
  name: string;
  municipality: string | null;
  avatarAt: string | null;
};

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

/** La información de la persona a cargo de una tarea: su nombre y su municipio. */
export default function AssigneeSheet(props: Props) {
  const review = useReview();
  const name = () => props.person.name;
  const avatar = () =>
    review.peopleAvatars.urlFor(props.person.id, props.person.avatarAt);
  return (
    <BottomSheet
      open={props.open}
      kicker="Persona"
      title={name()}
      compact
      onClose={props.onClose}
    >
      <div class={styles.content}>
        <div class={styles.card}>
          <Avatar name={name()} src={avatar()} size="lg" />
          <p class={styles.municipality}>
            <Show
              when={props.person.municipality}
              fallback="Sin municipio registrado"
            >
              {props.person.municipality}
            </Show>
          </p>
        </div>
      </div>
    </BottomSheet>
  );
}
