import {
  createComputed,
  createEffect,
  createSignal,
  createUniqueId,
  onCleanup,
} from 'solid-js';
import { keyboardHeight, scrollToReveal } from './sheet.utils';

/** Margen sobre la duración de la transición antes de cerrar por la fuerza (si no llega `transitionend`). */
const CLOSE_GRACE_MS = 80;

const FIELDS = 'input, select, textarea';
/** Los que abren teclado. */
const TYPED_FIELDS =
  'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="password"], input[type="number"], input[type="tel"], input[type="url"]';
/** Si el dedo se movió más que esto, estaba desplazando y no tocando. */
const TAP_SLOP_PX = 10;
/** Aire entre el campo enfocado y el borde del área que se ve. */
const REVEAL_GAP_PX = 12;

/** Desplaza solo la hoja: `scrollIntoView` también movería la página. */
function revealFocused(sheet: HTMLElement, covered: number) {
  const focused = document.activeElement;
  if (!focused || !sheet.contains(focused) || !focused.matches(FIELDS)) return;
  // con su etiqueta, para que se vea qué se está llenando
  const target = focused.closest('label') ?? focused;
  const box = sheet.getBoundingClientRect();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  sheet.scrollBy({
    top: scrollToReveal(
      target.getBoundingClientRect(),
      { top: box.top, bottom: box.bottom - covered },
      REVEAL_GAP_PX,
    ),
    behavior: still ? 'auto' : 'smooth',
  });
}

/** El campo que enfocaría un toque ahí: él mismo, o el de su etiqueta. */
function tappedField(target: Element): HTMLElement | null {
  // un botón u otro control dentro de la etiqueta hace lo suyo
  const control = target.closest('button, a, input, select, textarea, label');
  const field = control instanceof HTMLLabelElement ? control.control : control;
  return field instanceof HTMLElement && field.matches(TYPED_FIELDS)
    ? field
    : null;
}

/** Enfoca con `preventScroll` el campo que se toca (si fue un toque y no un desplazamiento). */
function focusWithoutPanning(sheet: HTMLElement): () => void {
  let start: { x: number; y: number } | undefined;
  const onStart = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    start = touch && { x: touch.clientX, y: touch.clientY };
  };
  const onEnd = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    const field = tappedField(event.target as Element);
    if (!start || !touch || !field || field.matches(':disabled')) return;
    // ya enfocado: el toque es para mover el cursor
    if (field === document.activeElement) return;
    const moved = Math.hypot(touch.clientX - start.x, touch.clientY - start.y);
    if (moved > TAP_SLOP_PX || !event.cancelable) return;
    event.preventDefault();
    field.focus({ preventScroll: true });
  };
  sheet.addEventListener('touchstart', onStart, { passive: true });
  sheet.addEventListener('touchend', onEnd);
  return () => {
    sheet.removeEventListener('touchstart', onStart);
    sheet.removeEventListener('touchend', onEnd);
  };
}

type BottomSheetOptions = {
  open: () => boolean;
  onClose: () => void;
};

/**
 * Estado, efectos y handlers de la hoja inferior. El `<dialog>` se enlaza con `setDialog`.
 */
export function useBottomSheet(options: BottomSheetOptions) {
  let dialog!: HTMLDialogElement;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  // Mientras la hoja está abierta es modal (el resto de la página, inerte). Al empezar a salir
  // deja de serlo: así la página responde de inmediato y solo se anima la salida.
  let modal = false;
  // Quien tenía el foco al abrir: `close()` se lo devuelve, y `show()` se lo quitaría de nuevo.
  let opener: HTMLElement | null = null;
  // Cada apertura o cierre invalida al anterior (un cuadro pendiente de una apertura vieja no debe pisar un cierre).
  let token = 0;
  const titleId = createUniqueId();
  // El contenido existe mientras la hoja está abierta y durante su animación de salida.
  const [rendered, setRendered] = createSignal(options.open());
  createComputed(() => {
    if (options.open()) setRendered(true);
  });

  function setDialog(element: HTMLDialogElement) {
    dialog = element;
  }

  /** Duración de la transición según el CSS (0 si no hay, o si se pidió menos movimiento). */
  function transitionMs(): number {
    const raw = window.getComputedStyle(dialog).transitionDuration ?? '';
    const first = raw.split(',')[0]?.trim() ?? '';
    const seconds = first.endsWith('ms')
      ? Number.parseFloat(first) / 1000
      : Number.parseFloat(first);
    return Number.isFinite(seconds) ? seconds * 1000 : 0;
  }

  /**
   * ¿Hay otra hoja abierta además de esta, aunque también esté saliendo? Mientras alguna siga modal, esta también:
   * si dejara de serlo, su fondo oscuro desaparecería de golpe en vez de desvanecerse con el de las demás.
   */
  function hasSheetBelow(): boolean {
    return [...document.querySelectorAll('dialog[open]')].some(
      (other) => other !== dialog,
    );
  }

  /** Sigue abierta y saliendo, pero sin bloquear la página: de modal a no modal. */
  function releaseModal() {
    // `close()` y `focus()` le devuelven el foco a quien abrió y pueden mover la página: WebKit
    // ignora `preventScroll` con el editor y se pierde el lugar. Se repone la posición.
    const left = window.scrollX;
    const top = window.scrollY;
    modal = false;
    // Ya sin `::backdrop`: el fondo oscuro lo da una sombra que se desvanece (ver el CSS).
    dialog.dataset.released = 'true';
    dialog.close();
    dialog.show();
    // `show()` enfoca lo primero de la hoja: el foco vuelve a quien abrió.
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    if (window.scrollX !== left || window.scrollY !== top) {
      window.scrollTo({ left, top, behavior: 'instant' });
    }
  }

  function finishClose() {
    clearTimeout(closeTimer);
    if (options.open()) return; // se volvió a abrir mientras salía
    if (dialog.open) dialog.close();
    modal = false;
    delete dialog.dataset.state;
    delete dialog.dataset.released;
    setRendered(false);
  }

  createEffect(() => {
    clearTimeout(closeTimer);
    token += 1;
    const mine = token;
    if (options.open()) {
      if (!modal) {
        // Primera apertura, o se reabre mientras salía (ya sin modal): vuelve a ser modal.
        if (dialog.open) dialog.close();
        opener = document.activeElement as HTMLElement | null;
        dialog.showModal();
        modal = true;
      }
      // Se fuerza el cálculo de estilo con la hoja fuera de pantalla; recién después se
      // pide el estado final, para que haya transición y no aparezca de golpe.
      dialog.getBoundingClientRect();
      requestAnimationFrame(() => {
        if (mine === token && options.open()) dialog.dataset.state = 'open';
      });
    } else if (dialog.open) {
      dialog.dataset.state = 'closing';
      // Con otra hoja abierta debajo, esta sigue modal hasta terminar de salir: si dejara de serlo, quedaría
      // fuera de la capa superior, por debajo de la otra, y su salida no se vería.
      if (modal && !hasSheetBelow()) releaseModal();
      const ms = transitionMs();
      if (ms <= 0) finishClose();
      else closeTimer = setTimeout(finishClose, ms + CLOSE_GRACE_MS);
    }
  });
  onCleanup(() => {
    clearTimeout(closeTimer);
    if (dialog.open) dialog.close();
  });

  // El teclado en pantalla: iOS no achica el viewport de diseño al abrirlo, pero sí el visual, y
  // dibuja el teclado encima. La hoja no se mueve (siguiendo el borde visible saltaba con cada
  // cambio de `offsetTop`): se deja un relleno del alto del teclado para llegar al último campo.
  // Solo se mide con un campo enfocado: al salir de él Safari avisa del cambio con retraso.
  const [keyboard, setKeyboard] = createSignal(0);
  createEffect(() => {
    const viewport = window.visualViewport;
    if (!options.open() || !viewport) return;
    const update = () => {
      const focused = document.activeElement;
      const typing = !!focused?.matches(FIELDS) && dialog.contains(focused);
      const height = typing ? keyboardHeight(window.innerHeight, viewport) : 0;
      if (height > 0) dialog.style.setProperty('--kb', `${height}px`);
      else dialog.style.removeProperty('--kb');
      setKeyboard(height);
    };
    // En la tarea siguiente: llega el clic del botón que se toca antes de que la hoja se mueva,
    // y pasar a otro campo no quita el relleno.
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const onFocusOut = () => {
      clearTimeout(leaving);
      leaving = setTimeout(update);
    };
    update();
    viewport.addEventListener('resize', update);
    dialog.addEventListener('focusin', update);
    dialog.addEventListener('focusout', onFocusOut);
    onCleanup(() => {
      clearTimeout(leaving);
      viewport.removeEventListener('resize', update);
      dialog.removeEventListener('focusin', update);
      dialog.removeEventListener('focusout', onFocusOut);
      dialog.style.removeProperty('--kb');
      setKeyboard(0);
    });
  });

  // Al tocar un campo, iOS desplaza toda la vista para sacarlo de detrás del teclado y la hoja
  // salta. Enfocarlo a mano con `preventScroll` lo evita.
  createEffect(() => {
    if (options.open()) onCleanup(focusWithoutPanning(dialog));
  });

  // Con teclado, el campo enfocado queda a la vista: al aparecer o cambiar de alto el teclado, y
  // al pasar a otro campo. En el cuadro siguiente, con la hoja ya acomodada.
  createEffect(() => {
    if (!options.open() || keyboard() === 0) return;
    let pending = 0;
    const reveal = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => revealFocused(dialog, keyboard()));
    };
    reveal();
    // Al terminar de crecer el relleno, el campo se vuelve a poner a la vista con la hoja ya en su sitio.
    const onGrown = (event: TransitionEvent) => {
      if (event.propertyName === 'padding-bottom') reveal();
    };
    dialog.addEventListener('focusin', reveal);
    dialog.addEventListener('transitionend', onGrown);
    onCleanup(() => {
      cancelAnimationFrame(pending);
      dialog.removeEventListener('focusin', reveal);
      dialog.removeEventListener('transitionend', onGrown);
    });
  });

  function onTransitionEnd(event: TransitionEvent) {
    if (
      event.target === dialog &&
      event.propertyName === 'transform' &&
      dialog.dataset.state === 'closing'
    ) {
      finishClose();
    }
  }

  function onBackdropClick(event: MouseEvent) {
    // Un clic sobre el fondo oscuro llega con el propio <dialog> como destino.
    if (event.target === dialog) options.onClose();
  }

  function onCancel(event: Event) {
    event.preventDefault();
    options.onClose();
  }

  return {
    titleId,
    rendered,
    setDialog,
    onTransitionEnd,
    onBackdropClick,
    onCancel,
    // El `close` que provoca `releaseModal` no es un cierre pedido por la persona.
    keyboard,
    onNativeClose: () => {
      if (dialog.dataset.state !== 'closing') options.onClose();
    },
    onCloseClick: () => options.onClose(),
  };
}
