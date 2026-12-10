import type { Task } from '@colaboradocs/review-core';
import {
  BottomSheet,
  type SheetLayerProps,
  useReview,
} from '@colaboradocs/review-ui';
import { Show } from 'solid-js';
import Avatar from '@/shared/ui/Avatar/Avatar';
import styles from './AssigneeSheet.module.css';

type Props = SheetLayerProps<undefined> & {
  /** La tarea de la que se abre quien la tiene. */
  task: Task;
};

/** La información de la persona a cargo de una tarea: su nombre y su municipio. */
export default function AssigneeSheet(props: Props) {
  const review = useReview();
  const name = () => props.task.assigneeName ?? '';
  const avatar = () =>
    review.peopleAvatars.urlFor(
      props.task.assigneeId,
      props.task.assigneeAvatarAt,
    );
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
              when={props.task.assigneeMunicipality}
              fallback="Sin municipio registrado"
            >
              {props.task.assigneeMunicipality}
            </Show>
          </p>
        </div>
      </div>
    </BottomSheet>
  );
}
