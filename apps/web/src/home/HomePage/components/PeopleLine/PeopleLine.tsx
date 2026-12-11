import { summarizePeople } from '@colaboradocs/review-core';
import UsersIcon from 'lucide-solid/icons/users';
import styles from './PeopleLine.module.css';

/** «👥 Ana, Luis, Eva y 4 más» (el rol, «Responsable» o «Participantes», va en el `title`): tres nombres como mucho, para que la tarjeta no crezca. */
export default function PeopleLine(props: { label: string; people: string }) {
  const summary = () => summarizePeople(props.people);
  const text = () => {
    const { shown, more } = summary();
    return more > 0 ? `${shown.join(', ')} y ${more} más` : shown.join(', ');
  };

  return (
    <span class={styles.people} title={`${props.label}: ${props.people}`}>
      <UsersIcon size={14} aria-hidden="true" class={styles.icon} />
      <span class={styles.text}>{text()}</span>
    </span>
  );
}
