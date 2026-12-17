import { type Accessor, createMemo, For, type JSX } from 'solid-js';

type Props<T> = {
  each: T[];
  id: (item: T) => string;
  children: (item: Accessor<T>) => JSX.Element;
};

/**
 * Como `For`, pero por id: cada sondeo trae objetos nuevos, y `For` volvería a crear cada fila,
 * perdiendo lo plegado y lo que se está escribiendo. Aquí la fila queda y solo cambian sus datos.
 */
export default function ForById<T>(props: Props<T>) {
  const byId = createMemo(
    () => new Map(props.each.map((item) => [props.id(item), item])),
  );
  return (
    <For each={props.each.map(props.id)}>
      {(id) => {
        // Al quitarse una fila, se queda con lo último que tuvo hasta que se desmonta.
        const item = createMemo<T>(
          (previous) => byId().get(id) ?? previous,
          byId().get(id) as T,
        );
        return props.children(item);
      }}
    </For>
  );
}
