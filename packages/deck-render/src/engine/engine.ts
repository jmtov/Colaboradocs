import type { ColorMode } from '@colaboradocs/deck-core';
import { createCountdowns } from './countdown';
import {
  CLICK_IGNORE_SELECTOR,
  ENGINE_DEFAULTS,
  KEY_IGNORE_SELECTOR,
  SCROLL_SETTLE_MS,
  VIRTUAL_WINDOW,
} from './engine.constants';
import type {
  DeckEngine,
  DeckEngineOptions,
  PreviewChange,
} from './engine.types';
import {
  clampIndex,
  counterText,
  indexFromScroll,
  isInWindow,
  isPrevZone,
  keyAction,
  otherMode,
  progressFraction,
  scrollLeftFor,
} from './engine.utils';
import { createMarquees } from './marquee';
import { createPreviewBridge } from './preview';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * El motor del deck, sin framework y sin globales: recibe la raíz (`.deck-root`, con su carril
 * `.deck-track` y sus slides) y registra todo sobre ella; `destroy()` lo quita todo.
 *
 * La fuente de verdad de la slide actual es el desplazamiento del carril (el dedo, el trackpad o los
 * botones lo mueven); `go` solo lo desplaza. El motor no es dueño de la URL ni del almacenamiento de la
 * página: avisa por `onSlide` y quien lo monta decide.
 */
export function createDeckEngine(
  root: HTMLElement,
  options: DeckEngineOptions = {},
): DeckEngine {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const track = root.querySelector<HTMLElement>('.deck-track');
  if (!track) throw new Error('El deck no tiene carril (.deck-track).');
  const o = {
    ...ENGINE_DEFAULTS,
    baseMode: 'light' as ColorMode,
    themeToggle: true,
    preview: false,
    virtualize: false,
    ...stripUndefined(options),
  };

  const bar = root.querySelector<HTMLElement>('.deck-bar');
  const counter = root.querySelector<HTMLElement>('.deck-counter');
  const mql = view?.matchMedia?.(REDUCED_MOTION);
  const reduced = () => mql?.matches === true;

  const disposers: Array<() => void> = [];
  const listen = <T extends EventTarget>(
    target: T,
    type: string,
    handler: (e: never) => void,
    opts?: AddEventListenerOptions,
  ) => {
    target.addEventListener(type, handler as EventListener, opts);
    disposers.push(() =>
      target.removeEventListener(type, handler as EventListener, opts),
    );
  };

  const readSlides = () =>
    Array.from(track.children).filter((el): el is HTMLElement =>
      el.classList.contains('slide'),
    );
  let slides = readSlides();
  let cur = -1;
  // La slide a la que pertenece el carril y con qué ancho se midió: si el ancho cambia (se gira el
  // celular, el panel se redimensiona), el navegador reajusta el scroll a otra slide y se corrige.
  let anchor = 0;
  let measuredWidth = 0;
  // Slide a la que va un desplazamiento pedido: mientras llega, los índices intermedios no cuentan.
  let pending: number | null = null;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;

  if (!root.hasAttribute('tabindex')) root.tabIndex = 0;
  const marquees = createMarquees(reduced());
  const countdowns = createCountdowns(root, {
    maxHours: o.countdownMaxHours,
    preview: o.preview,
  });

  // ---------- virtualización ----------
  // El HTML de cada slide (lo de dentro de la `<section>`) tal como llegó, para rellenarla al acercarse. Se
  // guarda una vez y no se vuelve a leer del DOM: así el contenido siempre vuelve limpio (marquesinas y
  // animación de entrada desde cero). La `<section>` nunca se quita: conserva clases, estilo y ancho.
  const pristine = new WeakMap<HTMLElement, string>();
  const isLazy = (s: HTMLElement) => s.hasAttribute('data-lazy');
  let printing = false;

  function keepHtml(s: HTMLElement) {
    if (o.virtualize && !isLazy(s)) pristine.set(s, s.innerHTML);
  }

  function dehydrate(s: HTMLElement) {
    if (isLazy(s)) return;
    if (!pristine.has(s)) pristine.set(s, s.innerHTML);
    s.replaceChildren();
    s.setAttribute('data-lazy', '');
    s.setAttribute('aria-hidden', 'true');
  }

  function hydrate(s: HTMLElement) {
    if (!isLazy(s)) return;
    s.innerHTML = pristine.get(s) ?? '';
    s.removeAttribute('data-lazy');
  }

  /** Rellena las slides cercanas a `n` y vacía las lejanas. Devuelve si cambió algo en la slide `n` (rellenada). */
  function syncWindow(n: number): boolean {
    if (!o.virtualize) return false;
    let changed = false;
    let target = false;
    slides.forEach((s, i) => {
      const keep = printing || isInWindow(i, n, VIRTUAL_WINDOW);
      if (keep && isLazy(s)) {
        hydrate(s);
        marquees.setup(s);
        changed = true;
        if (i === n) target = true;
      } else if (!keep && !isLazy(s)) {
        dehydrate(s);
        changed = true;
      }
    });
    if (changed) {
      marquees.prune();
      countdowns.refresh();
    }
    return target;
  }

  function apply(n: number, notify: boolean) {
    if (n === cur) return;
    const focused = doc.activeElement;
    const leaving = slides[cur];
    const focusInside = !!focused && !!leaving?.contains(focused);
    // Antes de marcar la activa: si su contenido acaba de aparecer, se calcula su estilo ya (así la animación de entrada sí corre).
    if (syncWindow(n)) void slides[n]?.offsetWidth;
    slides.forEach((s, i) => {
      const active = i === n;
      s.classList.toggle('is-active', active);
      s.setAttribute('aria-hidden', active ? 'false' : 'true');
      s.toggleAttribute('inert', !active);
    });
    // Si el foco estaba dentro de la slide que se va (ahora inerte), vuelve a la raíz para no perder el teclado.
    if (focusInside) root.focus({ preventScroll: true });
    cur = n;
    marquees.activate(slides[n]);
    if (bar)
      bar.style.transform = `scaleX(${progressFraction(n, slides.length)})`;
    if (counter) counter.textContent = counterText(n, slides.length);
    if (notify) o.onSlide?.(n);
  }

  /** Vuelve a la slide `anchor` con el ancho actual, sin animación. */
  function hold() {
    const w = track?.clientWidth ?? 0;
    if (!track || w === 0) return;
    measuredWidth = w;
    track.scrollTo({
      left: scrollLeftFor(anchor, w, slides.length),
      behavior: 'instant',
    });
  }

  function settle() {
    clearTimeout(settleTimer);
    pending = null;
    onScroll();
  }

  function onScroll() {
    const w = track?.clientWidth ?? 0;
    if (!track || w === 0 || w !== measuredWidth) return;
    if (pending !== null) {
      if (Math.abs(track.scrollLeft - pending * w) < 2) settle();
      return;
    }
    anchor = indexFromScroll(track.scrollLeft, w, slides.length);
    apply(anchor, true);
  }

  function go(target: number, opts: { instant?: boolean } = {}) {
    if (destroyed || slides.length === 0) return;
    const n = clampIndex(target, slides.length);
    const previous = cur;
    anchor = n;
    apply(n, true);
    const w = track?.clientWidth ?? 0;
    if (!track || w === 0) return;
    measuredWidth = w;
    // Un salto largo no se anima: los huecos del camino pasarían como páginas vacías.
    const far = o.virtualize && Math.abs(n - previous) > VIRTUAL_WINDOW;
    const instant = opts.instant === true || reduced() || far;
    pending = instant ? null : n;
    track.scrollTo({
      left: scrollLeftFor(n, w, slides.length),
      behavior: instant ? 'instant' : 'smooth',
    });
    if (pending !== null) {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, SCROLL_SETTLE_MS);
    }
  }

  const next = () => go(cur + 1);
  const prev = () => go(cur - 1);

  // ---------- tema ----------
  const storage = () => {
    try {
      return view?.localStorage;
    } catch {
      return undefined;
    }
  };
  function toggleTheme() {
    if (!o.themeToggle) return;
    const now = (root.dataset.theme as ColorMode | undefined) ?? o.baseMode;
    const other = otherMode(now);
    root.dataset.theme = other;
    try {
      storage()?.setItem(o.themeKey, other);
    } catch {
      // sin almacenamiento (modo privado, bloqueado): el modo vale para esta visita
    }
  }
  if (o.themeToggle) {
    let saved: string | null | undefined;
    try {
      saved = storage()?.getItem(o.themeKey);
    } catch {
      saved = undefined;
    }
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  }

  // ---------- teclado, clic y puntero: todo sobre la raíz ----------
  listen(root, 'keydown', (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest(KEY_IGNORE_SELECTOR))
      return;
    switch (keyAction(e.key)) {
      case 'next':
        e.preventDefault();
        next();
        break;
      case 'prev':
        e.preventDefault();
        prev();
        break;
      case 'first':
        go(0);
        break;
      case 'last':
        go(slides.length - 1);
        break;
      case 'theme':
        toggleTheme();
        break;
      case 'fullscreen':
        if (doc.fullscreenElement) void doc.exitFullscreen?.();
        else void root.requestFullscreen?.();
        break;
    }
  });

  // La navegación no cubre la slide (así se puede desplazar): el clic en la slide avanza, y en su cuarto
  // izquierdo vuelve. No cuentan los clics en enlaces o botones ni los que terminan una selección de texto.
  // En la vista previa no hay clic para pasar de slide: estorba al editar.
  listen(root, 'click', (e: MouseEvent) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (target.closest('.deck-prev')) return prev();
    if (target.closest('.deck-next')) return next();
    if (target.closest('.deck-theme')) return toggleTheme();
    if (o.preview) return;
    if (target.closest(CLICK_IGNORE_SELECTOR)) return;
    if (String(view?.getSelection())) return;
    root.focus({ preventScroll: true });
    const rect = root.getBoundingClientRect();
    if (isPrevZone(e.clientX, rect.left, rect.width)) prev();
    else next();
  });

  // Modo «idle» (sin actividad) y zona superior (el puntero muestra los controles).
  let idle: ReturnType<typeof setTimeout> | undefined;
  const wake = () => {
    root.classList.remove('is-idle');
    clearTimeout(idle);
    idle = setTimeout(() => root.classList.add('is-idle'), o.idleMs);
  };
  for (const type of ['mousemove', 'keydown', 'touchstart'])
    listen(root, type, wake, { passive: true });
  listen(
    root,
    'mousemove',
    (e: MouseEvent) =>
      root.classList.toggle(
        'is-top',
        e.clientY - root.getBoundingClientRect().top < o.topZone,
      ),
    { passive: true },
  );
  listen(root, 'mouseleave', () => root.classList.remove('is-top'));
  wake();

  // ---------- carril ----------
  listen(track, 'scroll', onScroll, { passive: true });
  listen(track, 'scrollend', settle);
  let observer: ResizeObserver | undefined;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => {
      if (track.clientWidth !== measuredWidth) hold();
    });
    observer.observe(track);
  }

  // Al imprimir, todas las páginas llevan contenido.
  if (o.virtualize && view) {
    listen(view, 'beforeprint', () => {
      printing = true;
      syncWindow(cur);
    });
    listen(view, 'afterprint', () => {
      printing = false;
      syncWindow(cur);
    });
  }

  // ---------- vista previa ----------
  const bridge = o.preview
    ? createPreviewBridge(root, () => slides[cur], o)
    : undefined;

  // ---------- arranque ----------
  for (const s of slides) keepHtml(s);
  anchor = clampIndex(o.initialIndex ?? 0, slides.length);
  syncWindow(anchor);
  for (const s of slides) if (!isLazy(s)) marquees.setup(s);
  hold();
  apply(anchor, false);
  void doc.fonts?.ready.then(() => {
    if (!destroyed) marquees.remeasure();
  });

  function replaceSlide(index: number, html: string) {
    const slide = slides[index];
    if (!slide || destroyed) return;
    const holder = doc.createElement('template');
    holder.innerHTML = html;
    const fresh = holder.content.firstElementChild;
    if (!(fresh instanceof HTMLElement)) return;
    // Se cambia lo de adentro y no el elemento: es el punto de anclaje del carril (scroll-snap) y,
    // si sale del DOM, Safari se engancha en la slide vecina.
    if (slide.classList.contains('is-active')) fresh.classList.add('is-active');
    fresh.setAttribute(
      'aria-hidden',
      slide.getAttribute('aria-hidden') ?? 'true',
    );
    if (slide.hasAttribute('inert')) fresh.setAttribute('inert', '');
    for (const { name } of [...slide.attributes])
      if (!fresh.hasAttribute(name)) slide.removeAttribute(name);
    for (const { name, value } of [...fresh.attributes])
      slide.setAttribute(name, value);
    slide.replaceChildren(...fresh.childNodes);
    keepHtml(slide);
    // Fuera de la ventana queda hueca (con el HTML nuevo guardado); dentro, con contenido.
    if (o.virtualize && !printing && !isInWindow(index, cur, VIRTUAL_WINDOW))
      dehydrate(slide);
    marquees.prune();
    if (!isLazy(slide)) marquees.setup(slide);
    if (slide.classList.contains('is-active')) marquees.activate(slide);
    countdowns.refresh();
  }

  function refresh() {
    if (destroyed) return;
    slides = readSlides();
    for (const s of slides) {
      keepHtml(s);
      if (!isLazy(s)) marquees.setup(s);
    }
    const keep = clampIndex(cur < 0 ? anchor : cur, slides.length);
    cur = -1;
    anchor = keep;
    apply(keep, false);
    countdowns.refresh();
    hold();
  }

  return {
    go,
    index: () => cur,
    count: () => slides.length,
    replaceSlide,
    refresh,
    setCells: (on) => bridge?.setCells(on),
    highlight: (blockIndex) => bridge?.highlight(blockIndex),
    setPreview: (change: PreviewChange) => bridge?.setPreview(change),
    toggleTheme,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(idle);
      clearTimeout(settleTimer);
      observer?.disconnect();
      for (const dispose of disposers.splice(0)) dispose();
      marquees.destroy();
      countdowns.destroy();
      bridge?.destroy();
      // La raíz queda completa, como llegó.
      for (const s of slides) hydrate(s);
      root.classList.remove('is-idle', 'is-top');
    },
  };
}

function stripUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}
