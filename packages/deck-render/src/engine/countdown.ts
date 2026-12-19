import { countdownDisplay } from './engine.utils';

/**
 * Las cuentas regresivas del deck (`.countdown`): una por segundo muestran lo que falta. El intervalo es
 * del motor y se limpia con `destroy`.
 */
export function createCountdowns(
  root: HTMLElement,
  options: { maxHours: number; preview: boolean },
) {
  let timers: HTMLElement[] = [];

  function tick() {
    for (const cd of timers) {
      const ms = new Date(cd.dataset.target ?? '').getTime() - Date.now();
      const view = countdownDisplay(ms, options.maxHours, options.preview);
      cd.hidden = view.hidden;
      if (!view.hidden)
        cd.textContent = `${cd.dataset.label ?? ''} ${view.time}`;
    }
  }

  /** Vuelve a buscar las cuentas (el HTML de una slide cambió) y las pinta. */
  function refresh() {
    timers = Array.from(root.querySelectorAll<HTMLElement>('.countdown'));
    tick();
  }

  refresh();
  const interval = setInterval(tick, 1000);

  return {
    refresh,
    destroy() {
      clearInterval(interval);
      timers = [];
    },
  };
}
