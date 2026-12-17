import PencilIcon from 'lucide-solid/icons/pencil-line';
import TrashIcon from 'lucide-solid/icons/trash';
import { type JSX, Show } from 'solid-js';
import ActionMenu from '../../ActionMenu/ActionMenu';
import type { ActionMenuItem } from '../../ActionMenu/ActionMenu.types';
import styles from './CommentItem.module.css';

type Props = {
  authorName: string;
  /** La foto; la pone quien usa el comentario. */
  avatar?: JSX.Element;
  /** Con esto, el nombre se toca y abre la tarjeta de la persona. */
  onAuthor?: () => void;
  /** La fecha, con «editado» o «pendiente de enviar» si toca. */
  when: string;
  onEdit?: () => void;
  onDelete?: () => void;
  /** El cuerpo: el texto, o la caja para editarlo. */
  children: JSX.Element;
};

/** Un comentario, igual en documentos y en tareas: quién, cuándo, sus opciones y lo que dice. */
export default function CommentItem(props: Props) {
  const actions = (): ActionMenuItem[] => [
    ...(props.onEdit
      ? [{ label: 'Editar', icon: PencilIcon, onSelect: props.onEdit }]
      : []),
    ...(props.onDelete
      ? [
          {
            label: 'Eliminar',
            icon: TrashIcon,
            danger: true,
            onSelect: props.onDelete,
          },
        ]
      : []),
  ];

  return (
    <article class={styles.comment}>
      <header class={styles.head}>
        {props.avatar}
        <span class={styles.who}>
          <Show
            when={props.onAuthor}
            fallback={<strong class={styles.name}>{props.authorName}</strong>}
          >
            <button
              type="button"
              class={`${styles.name} ${styles.link}`}
              onClick={() => props.onAuthor?.()}
            >
              {props.authorName}
            </button>
          </Show>
          <span>{props.when}</span>
        </span>
        <Show when={actions().length > 0}>
          <ActionMenu
            label="Opciones del comentario"
            size="xs"
            items={actions()}
          />
        </Show>
      </header>
      {props.children}
    </article>
  );
}
