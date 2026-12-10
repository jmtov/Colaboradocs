import type { Field } from '@colaboradocs/deck-core';
import { ICONS } from '@colaboradocs/deck-render';
import { Match, Switch } from 'solid-js';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';
import type { Path } from '@/deck/DeckEditorPage/features/deck/deck.utils';
import { toDisplayValue, toStoredValue } from '../FieldForm/FieldForm.utils';
import styles from './FieldInput.module.css';
import OptionButton from './OptionButton';

interface FieldInputProps {
  field: Field;
  value: unknown;
  path: Path;
}

const textareaClass = `${styles.input} ${styles.textarea}`;

/** El control de un campo que guarda un solo valor (texto, número, opción, casilla…). */
export default function FieldInput(props: FieldInputProps) {
  const checked = () =>
    props.field.type === 'boolean'
      ? (props.value ?? props.field.default ?? false) === true
      : false;
  const save = (raw: string | boolean) => {
    const stored = toStoredValue(props.field, raw);
    // Escribir seguido en el mismo campo cuenta como un solo paso para deshacer.
    if (stored === undefined) deckStore.remove(props.path);
    else deckStore.set(props.path, stored, props.path.join('.'));
  };
  const display = () => toDisplayValue(props.field, props.value);
  const blank = () => !props.field.required;
  const options = () =>
    props.field.type === 'select' ? props.field.options : [];
  return (
    <Switch>
      <Match
        when={props.field.type === 'longtext' || props.field.type === 'lines'}
      >
        <textarea
          class={textareaClass}
          rows={props.field.type === 'lines' ? 2 : 3}
          value={display()}
          onInput={(e) => save(e.currentTarget.value)}
        />
      </Match>
      <Match when={props.field.type === 'number'}>
        <input
          class={styles.input}
          type="number"
          step="any"
          min={props.field.type === 'number' ? props.field.min : undefined}
          value={display()}
          onInput={(e) => save(e.currentTarget.value)}
        />
      </Match>
      <Match when={props.field.type === 'boolean'}>
        <input
          class={styles.switch}
          type="checkbox"
          role="switch"
          aria-checked={checked()}
          checked={checked()}
          onChange={(e) => save(e.currentTarget.checked)}
        />
      </Match>
      <Match when={props.field.type === 'select'}>
        <OptionButton
          title={props.field.label}
          items={[
            ...(blank() ? [{ id: '', title: '—' }] : []),
            ...options().map((o) => ({ id: o.value, title: o.label })),
          ]}
          value={display()}
          onChange={save}
        />
      </Match>
      <Match when={props.field.type === 'icon'}>
        <OptionButton
          title={props.field.label}
          items={[
            { id: '', title: 'Sin icono' },
            ...Object.keys(ICONS).map((name) => ({ id: name, title: name })),
          ]}
          value={display()}
          onChange={save}
        />
      </Match>
      <Match when={props.field.type === 'category'}>
        <OptionButton
          title={props.field.label}
          items={[
            { id: '', title: 'Ninguna' },
            ...Array.from({ length: deckStore.categoryCount() }, (_, i) => ({
              id: String(i),
              title: String(i + 1),
            })),
          ]}
          value={display()}
          onChange={save}
        />
      </Match>
      <Match when={true}>
        <input
          class={styles.input}
          type="text"
          value={display()}
          placeholder={
            props.field.type === 'datetime'
              ? '2026-11-22T10:00:00-05:00'
              : undefined
          }
          onInput={(e) => save(e.currentTarget.value)}
        />
      </Match>
    </Switch>
  );
}
