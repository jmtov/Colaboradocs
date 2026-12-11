import type { LucideIcon } from 'lucide-solid';
import ArrowRightIcon from 'lucide-solid/icons/arrow-right';
import { For, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import Avatar from '@/shared/ui/Avatar/Avatar';
import CollapsibleSection from '@/shared/ui/CollapsibleSection/CollapsibleSection';
import styles from './PeopleCards.module.css';

export type PersonCard = {
  name: string;
  /** La línea de debajo del nombre: su municipio, o su rol. */
  municipality: string | null;
  /** Su imagen (una dirección `blob:`); sin ella, sus iniciales. */
  avatar?: string | null;
};

type Props = {
  /** «Responsable», «Participantes». */
  title: string;
  people: PersonCard[];
  /** Abrir la tarjeta de la persona; sin esto, los bloques no son botones. */
  onOpen?: (name: string) => void;
  /** Con la sección abierta ya al principio. */
  defaultOpen?: boolean;
  /** Un icono antes del título. */
  icon?: LucideIcon;
  /** Sangra el título para alinearlo con los tabs (en la página de una etiqueta). */
  inset?: boolean;
  /** Clase de la sección en lugar de la de los documentos (márgenes). */
  class?: string;
};

/** Las personas de un documento (quién responde, quién estuvo) como bloques; tocar uno abre su tarjeta. */
export default function PeopleCards(props: Props) {
  return (
    <CollapsibleSection
      id={`people-${props.title}`}
      title={props.title}
      note={`(${props.people.length})`}
      defaultOpen={props.defaultOpen ?? false}
      icon={props.icon}
      inset={props.inset}
      class={props.class ?? styles.people}
    >
      <div class={styles.cards}>
        <For each={props.people}>
          {(person) => (
            <Dynamic
              component={props.onOpen ? 'button' : 'div'}
              type={props.onOpen ? 'button' : undefined}
              class={styles.card}
              onClick={
                props.onOpen ? () => props.onOpen?.(person.name) : undefined
              }
            >
              <Avatar name={person.name} src={person.avatar} size="md" />
              <span class={styles.text}>
                <span class={styles.name}>{person.name}</span>
                <span class={styles.municipality}>{person.municipality}</span>
              </span>
              <Show when={props.onOpen}>
                <ArrowRightIcon class={styles.icon} />
              </Show>
            </Dynamic>
          )}
        </For>
      </div>
    </CollapsibleSection>
  );
}
