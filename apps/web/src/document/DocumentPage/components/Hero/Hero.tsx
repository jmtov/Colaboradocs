import { type DocumentKind, KIND_GROUPS } from '@colaboradocs/review-core';
import { For, type JSX, Show } from 'solid-js';
import styles from './Hero.module.css';

type Props = {
  title: string;
  version: string;
  /** Clase de documento; «otro» no se rotula. */
  type?: DocumentKind;
  eyebrow?: string;
  lead?: string;
  /** Líneas de autoría bajo el texto («Creado por…», «Editado por…»). */
  credits?: string[];
  /** Con esto, las líneas de autoría son un botón (abre las versiones). */
  onCredits?: () => void;
  /** Una marca (el icono de una etiqueta) entre la línea de arriba y el título. */
  mark?: JSX.Element;
  /** Menos aire arriba y abajo: para páginas que no son un documento. */
  compact?: boolean;
};

export default function Hero(props: Props) {
  /** El tipo como texto, antes de la línea de arriba; «otro» no se rotula. */
  const kind = () =>
    props.type && props.type !== 'other'
      ? KIND_GROUPS.find((group) => group.kind === props.type)?.singular
      : undefined;

  return (
    <section class={styles.hero} data-compact={props.compact ? '' : undefined}>
      <div class={styles.main}>
        <span class={styles.eyebrow}>
          <Show when={kind()}>{kind()} · </Show>
          {(props.eyebrow ?? 'Borrador · versión {version}').replace(
            '{version}',
            props.version,
          )}
        </span>
        <Show when={props.mark}>
          <div class={styles.mark}>{props.mark}</div>
        </Show>
        <h1 class={styles.title}>{props.title}</h1>
        <Show when={props.lead}>
          <p class={styles.lead}>{props.lead}</p>
        </Show>
        <Show when={props.credits?.length}>
          <Show
            when={props.onCredits}
            fallback={
              <div class={styles.credits}>
                <For each={props.credits}>{(line) => <span>{line}</span>}</For>
              </div>
            }
          >
            {(open) => (
              <button
                type="button"
                data-flat
                class={`${styles.credits} ${styles.creditsButton}`}
                title="Ver el historial de versiones"
                aria-haspopup="dialog"
                onClick={() => open()()}
              >
                <For each={props.credits}>{(line) => <span>{line}</span>}</For>
              </button>
            )}
          </Show>
        </Show>
      </div>
    </section>
  );
}
