import type { Field } from '@colaboradocs/deck-core';
import { ICONS } from '@colaboradocs/deck-render';
import { SwitchRow, TextAreaRow, TextRow } from '@enrique/ui';
import { Match, Switch } from 'solid-js';
import { deckStore } from '@/deck/DeckEditorPage/features/deck/deck.store';
import type { Path } from '@/deck/DeckEditorPage/features/deck/deck.utils';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { toDisplayValue, toStoredValue } from '../FieldForm/FieldForm.utils';

interface FieldEntryProps {
  field: Field;
  value: unknown;
  path: Path;
}

/** La fila de un campo que guarda un solo valor (texto, número, opción, casilla…). */
export default function FieldEntry(props: FieldEntryProps) {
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
  const select = (
    items: { id: string; title: string }[],
    placeholder: string,
  ) => (
    <ItemSelectField
      kicker="Slide"
      label={props.field.label}
      hint={props.field.help}
      items={items}
      selection="single"
      value={[display()]}
      placeholder={placeholder}
      onChange={([id]) => {
        if (id !== undefined) save(id);
      }}
    />
  );
  return (
    <Switch>
      <Match
        when={props.field.type === 'longtext' || props.field.type === 'lines'}
      >
        <TextAreaRow
          label={props.field.label}
          hint={props.field.help}
          value={display()}
          onInput={save}
        />
      </Match>
      <Match when={props.field.type === 'number'}>
        <TextRow
          label={props.field.label}
          hint={props.field.help}
          type="number"
          step="any"
          min={props.field.type === 'number' ? props.field.min : undefined}
          value={display()}
          onInput={save}
        />
      </Match>
      <Match when={props.field.type === 'boolean'}>
        <SwitchRow
          label={props.field.label}
          hint={props.field.help}
          checked={checked()}
          onChange={save}
        />
      </Match>
      <Match when={props.field.type === 'select'}>
        {select(
          [
            ...(blank() ? [{ id: '', title: '—' }] : []),
            ...options().map((o) => ({ id: o.value, title: o.label })),
          ],
          '—',
        )}
      </Match>
      <Match when={props.field.type === 'icon'}>
        {select(
          [
            { id: '', title: 'Sin icono' },
            ...Object.keys(ICONS).map((name) => ({ id: name, title: name })),
          ],
          'Sin icono',
        )}
      </Match>
      <Match when={props.field.type === 'category'}>
        {select(
          [
            { id: '', title: 'Ninguna' },
            ...Array.from({ length: deckStore.categoryCount() }, (_, i) => ({
              id: String(i),
              title: String(i + 1),
            })),
          ],
          'Ninguna',
        )}
      </Match>
      <Match when={true}>
        <TextRow
          label={props.field.label}
          hint={props.field.help}
          value={display()}
          placeholder={
            props.field.type === 'datetime'
              ? '2026-11-22T10:00:00-05:00'
              : undefined
          }
          onInput={save}
        />
      </Match>
    </Switch>
  );
}
