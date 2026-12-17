import type { PersonAvatarRender } from '@colaboradocs/review-ui';
import { usePersonAvatar } from './person.hooks';

/** La foto de quien comentó; se la pasa la app a la revisión. */
export const renderPersonPhoto: PersonAvatarRender = (person) => {
  const avatar = usePersonAvatar();
  return avatar(person.id, person.name, person.avatarAt, 'xs')();
};
