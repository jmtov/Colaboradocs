import Avatar from '../Avatar/Avatar';
import styles from './PersonPill.module.css';

type Props = {
  name: string;
  /** La imagen (una dirección `blob:`); sin ella, las iniciales. */
  src?: string | null;
  /** `pill`: con caja (fondo y borde). `text`: sin caja, para no cargar la vista (por omisión `pill`). */
  variant?: 'pill' | 'text';
  /** Qué hace al tocarla (normalmente abrir la tarjeta de la persona). */
  onClick: () => void;
  title?: string;
};

/** Una persona como botón: su foto pequeña y su nombre. */
export default function PersonPill(props: Props) {
  return (
    <button
      type="button"
      data-flat
      data-variant={props.variant ?? 'pill'}
      class={styles.pill}
      title={props.title}
      onClick={() => props.onClick()}
    >
      <Avatar name={props.name} src={props.src} size="xs" />
      <span class={styles.name}>{props.name}</span>
    </button>
  );
}
