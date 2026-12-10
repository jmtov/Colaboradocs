import type { Label } from '@colaboradocs/review-core';
import { For, Show } from 'solid-js';
import styles from './LabelTags.module.css';

type Props = {
  labels: Label[];
};

/** Las etiquetas de una tarea, un documento o una presentación, como marcas chicas en línea. Sin etiquetas no dibuja nada. */
export default function LabelTags(props: Props) {
  return (
    <Show when={props.labels.length > 0}>
      <span class={styles.tags}>
        <For each={props.labels}>
          {(label) => <span class={styles.tag}>{label.name}</span>}
        </For>
      </span>
    </Show>
  );
}
