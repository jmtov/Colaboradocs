import type { EventGuest } from '@colaboradocs/review-core';
import { Button, Menu, type MenuItem, Row } from '@enrique/ui';
import CheckIcon from 'lucide-solid/icons/check';
import styles from './GuestRow.module.css';

type Props = {
  guest: EventGuest;
  menu: MenuItem[];
  onToggle: () => void;
};

/** Un asistente: sus datos, el botón de asistencia y el menú. */
export default function GuestRow(props: Props) {
  return (
    <li class={styles.item}>
      <Row
        title={props.guest.name}
        description={[
          props.guest.isTeam ? 'Equipo' : null,
          props.guest.phone,
          // Vacíos cuando quien mira no puede ver el contacto (equipo).
          [props.guest.neighborhood, props.guest.municipality]
            .filter(Boolean)
            .join(', '),
        ]
          .filter(Boolean)
          .join(' · ')}
        trailing={
          <div class={styles.actions}>
            <Button
              icon={CheckIcon}
              variant={props.guest.attendedAt ? 'solid' : 'outline'}
              pressed={Boolean(props.guest.attendedAt)}
              onClick={props.onToggle}
            >
              {props.guest.attendedAt ? 'Asistió' : 'Marcar'}
            </Button>
            <Menu
              label={`Opciones de ${props.guest.name}`}
              trigger={{ size: 'md' }}
              items={props.menu}
            />
          </div>
        }
      />
    </li>
  );
}
