import { useReview } from '@colaboradocs/review-ui';
import type { JSX } from 'solid-js';
import Avatar from '@/shared/ui/Avatar/Avatar';

/** Cómo se pinta la imagen de una persona en una fila (la pide una vez; sin imagen, sus iniciales). */
export type AvatarOf = (
  id: string | undefined,
  name: string,
  avatarAt: string | null | undefined,
  /** Por omisión, `sm`. */
  size?: 'xs' | 'sm' | 'md' | 'lg',
) => () => JSX.Element;

export function usePersonAvatar(): AvatarOf {
  const review = useReview();
  return (id, name, avatarAt, size) => () => (
    <Avatar
      name={name}
      src={review.peopleAvatars.urlFor(id ?? null, avatarAt ?? null)}
      size={size ?? 'sm'}
    />
  );
}
