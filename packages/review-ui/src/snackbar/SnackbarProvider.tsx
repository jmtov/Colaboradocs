import { createEffect, For, type ParentProps } from 'solid-js';
import styles from './Snackbar.module.css';
import { SnackbarContext } from './snackbar.context';
import { createSnackbarStore } from './snackbar.store';
import type { SnackbarStore } from './snackbar.types';

/**
 * Único punto de montaje de los avisos breves. Quien quiera dar uno lo pide con
 * `useSnackbar().show(...)`; no monta nada por su cuenta. Va dentro del `ReviewProvider`,
 * junto a las hojas.
 *
 * La capa es un `popover` manual: entra a la capa superior del navegador *después* de las
 * hojas (`<dialog>` modal) que ya estén abiertas, así que un aviso se ve también encima de una hoja.
 */
type Props = ParentProps<{
  /** El store a usar; sin él, el proveedor crea el suyo. `ReviewProvider` lo pasa para que el store de la revisión también pueda avisar. */
  store?: SnackbarStore;
}>;

export default function SnackbarProvider(props: Props) {
  const store = props.store ?? createSnackbarStore();
  let host!: HTMLDivElement;

  createEffect(() => {
    const visible = store.items().length > 0;
    // Sin soporte de `popover` (navegadores viejos) queda como un `fixed` normal.
    if (typeof host.showPopover !== 'function') return;
    if (visible && !host.matches(':popover-open')) host.showPopover();
    if (!visible && host.matches(':popover-open')) host.hidePopover();
  });

  return (
    <SnackbarContext.Provider
      value={{ show: store.show, success: store.success, error: store.error }}
    >
      {props.children}
      <div ref={host} popover="manual" class={styles.host}>
        <For each={store.items()}>
          {(item) => (
            <button
              type="button"
              class={styles.snackbar}
              data-tone={item.tone}
              role={item.tone === 'error' ? 'alert' : 'status'}
              onClick={() => store.dismiss(item.id)}
            >
              {item.message}
            </button>
          )}
        </For>
      </div>
    </SnackbarContext.Provider>
  );
}
