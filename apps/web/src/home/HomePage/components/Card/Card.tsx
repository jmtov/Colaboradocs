import type { Label } from '@colaboradocs/review-core';
import { type JSX, Show } from 'solid-js';
import Link from '@/shared/router/Link';
import LabelTags from '@/shared/ui/LabelTags/LabelTags';
import styles from './Card.module.css';

type Props = {
  href: string;
  /** La línea de arriba, en monoespaciado («Acta · 2026-11-24»). */
  meta: string;
  title: string;
  description?: string | null;
  /** Sus etiquetas, bajo el título. */
  labels?: Label[];
  /** El pie, a la izquierda (contadores). */
  footer?: JSX.Element;
  /** El pie, a la derecha («justo ahora»). */
  time?: string;
  /** El menú de la esquina (solo admins): va fuera del enlace. */
  menu?: JSX.Element;
  /** Entre el título y el pie (personas…). */
  children?: JSX.Element;
};

/** Una tarjeta de la home: un documento, una presentación o una etiqueta. */
export default function Card(props: Props) {
  return (
    <li class={styles.item}>
      <Link
        lift
        href={props.href}
        class={props.menu ? `${styles.card} ${styles.withMenu}` : styles.card}
      >
        <span class={styles.meta}>{props.meta}</span>
        <span class={styles.title}>{props.title}</span>
        <Show when={props.description}>
          <span class={styles.description}>{props.description}</span>
        </Show>
        <Show when={props.labels && props.labels.length > 0}>
          <span class={styles.labels}>
            <LabelTags labels={props.labels ?? []} />
          </span>
        </Show>
        {props.children}
        <Show when={props.footer || props.time}>
          <span class={styles.footer}>
            {props.footer}
            <Show when={props.time}>
              <span class={styles.time}>{props.time}</span>
            </Show>
          </span>
        </Show>
      </Link>
      <Show when={props.menu}>
        <div class={styles.menu}>{props.menu}</div>
      </Show>
    </li>
  );
}
