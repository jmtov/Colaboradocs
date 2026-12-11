import type { LucideIcon } from 'lucide-solid';
import ChevronDownIcon from 'lucide-solid/icons/chevron-down';
import { createSignal, type JSX, Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import styles from './CollapsibleSection.module.css';

type Props = {
  /** Id del título (para `aria-labelledby`). */
  id: string;
  title: string;
  /** Lo que se ve junto al título mientras está plegada: «(2)», «(7 secciones)». */
  note?: string;
  /** La nota se ve también con la sección abierta (la cantidad, por ejemplo). */
  noteAlways?: boolean;
  /** Un icono antes del título. */
  icon?: LucideIcon;
  children: JSX.Element;
  /** Si arranca abierta. Por defecto sí. */
  defaultOpen?: boolean;
  /** Sangra el título lo que el relleno de un tab, para alinearlo con los tabs de la home. */
  inset?: boolean;
  /** Clase de la sección (márgenes). */
  class?: string;
};

/** La sección plegable de toda la app (documento, etiquetas, fijados): un solo estilo, al tamaño de los tabs. El estado no se guarda. */
export default function CollapsibleSection(props: Props) {
  const [open, setOpen] = createSignal(props.defaultOpen ?? true);

  return (
    <section class={props.class} aria-labelledby={props.id}>
      <h2
        id={props.id}
        class={styles.heading}
        classList={{ [styles.inset]: props.inset }}
      >
        <button
          type="button"
          data-flat
          class={styles.toggle}
          aria-expanded={open()}
          onClick={() => setOpen(!open())}
        >
          <Show when={props.icon}>
            {(Icon) => <Dynamic component={Icon()} class={styles.icon} />}
          </Show>
          <span class={styles.title}>{props.title}</span>
          <Show when={(props.noteAlways || !open()) && props.note}>
            <span class={styles.note}>{props.note}</span>
          </Show>
          <ChevronDownIcon
            class={`${styles.chevron} ${open() ? '' : styles.closed}`}
          />
        </button>
      </h2>
      <Show when={open()}>
        <div class={styles.body}>{props.children}</div>
      </Show>
    </section>
  );
}
