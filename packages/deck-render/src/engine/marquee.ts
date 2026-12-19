import { MARQUEE_PAUSE_MS, MARQUEE_PX_PER_S } from './engine.constants';

interface Marquee {
  el: HTMLElement;
  over: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  observer: ResizeObserver | undefined;
  onEnd: () => void;
}

/**
 * Texto del eyebrow o del speaker que no cabe en una línea: se desliza en bucle (dos copias, la segunda
 * justo donde empezó la primera). Una vuelta por vez; entre vueltas, una pausa. Solo se mueve el de la
 * slide activa. Con «reducir movimiento» el texto se parte en líneas (lo hace el CSS) y no se mide.
 */
export function createMarquees(reduce: boolean) {
  const all = new Map<HTMLElement, Marquee>();

  const track = (m: Marquee) => m.el.firstElementChild as HTMLElement;

  function stop(m: Marquee) {
    if (m.timer !== null) clearTimeout(m.timer);
    m.timer = null;
    track(m).classList.remove('run');
  }

  function run(m: Marquee) {
    if (m.timer !== null) clearTimeout(m.timer);
    m.timer = null;
    track(m).classList.remove('run');
    if (!m.over) return;
    // un cuadro sin la clase para que la animación arranque de cero
    m.timer = setTimeout(() => {
      m.timer = null;
      track(m).classList.add('run');
    }, MARQUEE_PAUSE_MS);
  }

  const inActive = (m: Marquee) =>
    m.el.closest('.slide')?.classList.contains('is-active') ?? false;

  function measure(m: Marquee) {
    const t = track(m);
    const text = t.firstElementChild as HTMLElement | null;
    if (!text) return;
    let copy = t.children[1] as HTMLElement | undefined;
    m.over = text.scrollWidth > m.el.clientWidth;
    if (m.over && !copy) {
      copy = text.cloneNode(true) as HTMLElement;
      copy.classList.add('mq-copy');
      copy.setAttribute('aria-hidden', 'true');
      t.appendChild(copy);
    } else if (!m.over && copy) {
      copy.remove();
    }
    if (m.over) {
      const view = m.el.ownerDocument.defaultView;
      const gap = view
        ? Number.parseFloat(view.getComputedStyle(t).columnGap)
        : 0;
      const dist = text.scrollWidth + (gap || 0);
      m.el.style.setProperty('--mq-dist', `${dist}px`);
      m.el.style.setProperty('--mq-dur', `${dist / MARQUEE_PX_PER_S}s`);
    }
    if (inActive(m) && !t.classList.contains('run') && m.timer === null) run(m);
    if (!m.over) stop(m);
  }

  function setup(slide: Element) {
    if (reduce) return;
    for (const el of slide.querySelectorAll<HTMLElement>('.mq')) {
      if (all.has(el) || !el.firstElementChild) continue;
      const m: Marquee = {
        el,
        over: false,
        timer: null,
        observer: undefined,
        onEnd: () => run(m),
      };
      all.set(el, m);
      track(m).addEventListener('animationend', m.onEnd);
      if (typeof ResizeObserver !== 'undefined') {
        m.observer = new ResizeObserver(() => measure(m));
        m.observer.observe(el);
      }
      measure(m);
    }
  }

  /** Solo se mueven los de la slide `active`; los demás se paran. */
  function activate(active: Element | undefined) {
    prune();
    for (const [el, m] of all) {
      if (active?.contains(el)) {
        m.timer = null;
        measure(m);
        run(m);
      } else {
        stop(m);
      }
    }
  }

  /** Suelta los que ya no están en el DOM (una slide se reemplazó). */
  function prune() {
    for (const m of [...all.values()]) if (!m.el.isConnected) release(m);
  }

  /** Vuelve a medir todos (por ejemplo cuando terminan de cargar las fuentes). */
  function remeasure() {
    for (const m of all.values()) measure(m);
  }

  function release(m: Marquee) {
    stop(m);
    m.observer?.disconnect();
    track(m).removeEventListener('animationend', m.onEnd);
    all.delete(m.el);
  }

  function destroy() {
    for (const m of [...all.values()]) release(m);
  }

  return { setup, activate, prune, remeasure, destroy };
}
