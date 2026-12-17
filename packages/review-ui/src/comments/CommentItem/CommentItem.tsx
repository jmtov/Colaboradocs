import CircleCheckIcon from 'lucide-solid/icons/circle-check';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import ReplyIcon from 'lucide-solid/icons/reply';
import RotateCcwIcon from 'lucide-solid/icons/rotate-ccw';
import TrashIcon from 'lucide-solid/icons/trash';
import { type JSX, Show } from 'solid-js';
import ActionMenu from '../../ActionMenu/ActionMenu';
import type { ActionMenuItem } from '../../ActionMenu/ActionMenu.types';
import Button from '../../Button/Button';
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
  /** Con esto, un botón de respuesta junto al menú. */
  onReply?: () => void;
  /** Marcar o quitar «resuelto» (solo la raíz de un hilo). */
  onResolve?: () => void;
  resolved?: boolean;
  onDelete?: () => void;
  /** Un pie de borde a borde, bajo el texto (quién resolvió el hilo). */
  footer?: JSX.Element;
  /** El cuerpo: el texto, o la caja para editarlo. */
  children: JSX.Element;
};

/** Un comentario, igual en documentos y en tareas: quién, cuándo, sus opciones y lo que dice. */
export default function CommentItem(props: Props) {
  const actions = (): ActionMenuItem[] => [
    ...(props.onEdit
      ? [{ label: 'Editar', icon: PencilIcon, onSelect: props.onEdit }]
      : []),
    ...(props.onResolve
      ? [
          {
            label: props.resolved ? 'Reabrir' : 'Marcar resuelto',
            icon: props.resolved ? RotateCcwIcon : CircleCheckIcon,
            onSelect: props.onResolve,
          },
        ]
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
    <article class={styles.comment} data-comment>
      <div class={styles.body}>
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
          <Show when={props.onReply}>
            <Button
              icon={ReplyIcon}
              size="xs"
              aria-label="Responder"
              onClick={() => props.onReply?.()}
            />
          </Show>
          <Show when={actions().length > 0}>
            <ActionMenu
              label="Opciones del comentario"
              size="xs"
              items={actions()}
            />
          </Show>
        </header>
        {props.children}
      </div>
      <Show when={props.footer}>
        <footer class={styles.footer}>{props.footer}</footer>
      </Show>
    </article>
  );
}
