import { Show } from 'solid-js';
import styles from './Avatar.module.css';
import { initialsOf } from './avatar.utils';

type Props = {
  name: string;
  /** La imagen (una dirección `blob:`); sin ella, las iniciales. */
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
};

/** La imagen de perfil de una persona, cuadrada como todo lo demás; sin imagen, sus iniciales. */
export default function Avatar(props: Props) {
  return (
    <span class={styles.avatar} data-size={props.size ?? 'sm'}>
      <Show
        when={props.src}
        fallback={<span aria-hidden="true">{initialsOf(props.name)}</span>}
      >
        {(src) => <img class={styles.image} src={src()} alt="" />}
      </Show>
    </span>
  );
}
