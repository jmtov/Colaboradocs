// @vitest-environment happy-dom

import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BottomSheet from './BottomSheet';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

/** Una hoja controlada desde fuera, como en la app. */
function mount(initiallyOpen = false) {
  const [open, setOpen] = createSignal(initiallyOpen);
  const onClose = vi.fn(() => setOpen(false));
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <BottomSheet open={open()} title="Una hoja" onClose={onClose}>
          <p>Contenido de la hoja</p>
        </BottomSheet>
      ),
      host,
    ),
  );
  const dialog = host.querySelector('dialog') as HTMLDialogElement;
  return { host, dialog, open, setOpen, onClose };
}

/** happy-dom no calcula transiciones: se simula la duración que daría el CSS. */
function cssTransition(duration: string) {
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    transitionDuration: duration,
  } as CSSStyleDeclaration);
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('BottomSheet sin transición (p. ej. «reducir movimiento»)', () => {
  it('abre y cierra de inmediato, y quita el contenido al cerrar', () => {
    const { host, dialog, setOpen } = mount();
    expect(dialog.open).toBe(false);
    setOpen(true);
    expect(dialog.open).toBe(true);
    expect(host.textContent).toContain('Contenido de la hoja');
    setOpen(false);
    expect(dialog.open).toBe(false);
    expect(host.textContent).not.toContain('Contenido de la hoja');
  });
});

describe('BottomSheet con transición', () => {
  it('al abrir se muestra fuera de pantalla y un instante después pasa a «open» (eso dispara el deslizamiento)', async () => {
    cssTransition('0.5s');
    const { dialog, setOpen } = mount();
    setOpen(true);
    expect(dialog.open).toBe(true);
    // todavía sin el estado final: no aparece de golpe
    expect(dialog.dataset.state).toBeUndefined();
    await wait(60);
    expect(dialog.dataset.state).toBe('open');
  });

  it('al cerrar sigue abierta y con su contenido mientras sale, y después se cierra', async () => {
    cssTransition('0.05s');
    const { host, dialog, setOpen } = mount(true);
    await wait(40);
    expect(dialog.dataset.state).toBe('open');

    setOpen(false);
    // saliendo: aún abierta, marcada «closing» y con el contenido puesto (no baja vacía)
    expect(dialog.open).toBe(true);
    expect(dialog.dataset.state).toBe('closing');
    expect(host.textContent).toContain('Contenido de la hoja');

    await wait(220);
    expect(dialog.open).toBe(false);
    expect(dialog.dataset.state).toBeUndefined();
    expect(host.textContent).not.toContain('Contenido de la hoja');
  });

  it('cierra en cuanto termina la transición del transform, sin esperar el plazo', async () => {
    cssTransition('5s');
    const { dialog, setOpen } = mount(true);
    await wait(40);
    setOpen(false);
    expect(dialog.open).toBe(true);
    // otras transiciones (p. ej. la del fondo) no cierran
    const other = new Event('transitionend', { bubbles: true });
    Object.defineProperty(other, 'propertyName', { value: 'opacity' });
    dialog.dispatchEvent(other);
    expect(dialog.open).toBe(true);
    const done = new Event('transitionend', { bubbles: true });
    Object.defineProperty(done, 'propertyName', { value: 'transform' });
    dialog.dispatchEvent(done);
    expect(dialog.open).toBe(false);
  });

  it('si se vuelve a abrir mientras sale, no se cierra', async () => {
    cssTransition('0.05s');
    const { dialog, setOpen } = mount(true);
    await wait(40);
    setOpen(false);
    await wait(20);
    setOpen(true);
    await wait(200);
    expect(dialog.open).toBe(true);
    expect(dialog.dataset.state).toBe('open');
  });

  it('Escape no cierra por su cuenta: pide cerrar para que salga animada', async () => {
    cssTransition('0.05s');
    const { dialog, onClose } = mount(true);
    await wait(40);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog.dataset.state).toBe('closing');
    await wait(220);
    expect(dialog.open).toBe(false);
  });
});

describe('BottomSheet: al salir deja de ser modal (la página responde mientras se anima)', () => {
  it('al empezar a cerrar pasa de modal a no modal, sin avisar como si la persona la hubiera cerrado', async () => {
    cssTransition('0.05s');
    const { dialog, setOpen, onClose } = mount(true);
    await wait(40);
    const calls: string[] = [];
    for (const method of ['showModal', 'show', 'close'] as const) {
      const original = HTMLDialogElement.prototype[method];
      vi.spyOn(HTMLDialogElement.prototype, method).mockImplementation(
        function (this: HTMLDialogElement) {
          calls.push(method);
          original.call(this);
        },
      );
    }

    setOpen(false);
    // Saliendo: se suelta lo modal (close) y sigue abierta sin bloquear (show).
    expect(calls.slice(0, 2)).toEqual(['close', 'show']);
    expect(dialog.open).toBe(true);
    expect(dialog.dataset.state).toBe('closing');
    await wait(220);
    expect(dialog.open).toBe(false);
    // El `close` del cambio no es un cierre pedido: `onClose` no se vuelve a llamar.
    expect(onClose).not.toHaveBeenCalled();
  });

  it('el foco vuelve a quien abrió la hoja, aunque show() lo lleve adentro', async () => {
    cssTransition('0.05s');
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const { dialog, setOpen } = mount();
    setOpen(true);
    await wait(40);
    // Como hace el navegador: show() enfoca lo primero enfocable de la hoja.
    const original = HTMLDialogElement.prototype.show;
    vi.spyOn(HTMLDialogElement.prototype, 'show').mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      original.call(this);
      this.querySelector('button')?.focus();
    });

    setOpen(false);
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(opener);
  });

  it('REGRESIÓN: si al devolver el foco el navegador mueve la página, se repone la posición', async () => {
    cssTransition('0.05s');
    const opener = document.createElement('div');
    opener.tabIndex = 0;
    document.body.appendChild(opener);
    opener.focus();
    const { setOpen } = mount();
    setOpen(true);
    await wait(40);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(3780);
    // Como WebKit con el editor: salta aunque se pida `preventScroll`.
    vi.spyOn(opener, 'focus').mockImplementation(() => {
      vi.spyOn(window, 'scrollY', 'get').mockReturnValue(2184);
    });

    setOpen(false);
    expect(scrollTo).toHaveBeenCalledWith({
      left: 0,
      top: 3780,
      behavior: 'instant',
    });
  });

  it('si se reabre mientras sale, vuelve a ser modal', async () => {
    cssTransition('0.05s');
    const { dialog, setOpen } = mount(true);
    await wait(40);
    setOpen(false);
    await wait(10);
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    setOpen(true);
    expect(showModal).toHaveBeenCalledTimes(1);
    await wait(200);
    expect(dialog.open).toBe(true);
    expect(dialog.dataset.state).toBe('open');
  });

  describe('teclado en pantalla', () => {
    function fakeKeyboard(visibleHeight: number) {
      const listeners: (() => void)[] = [];
      Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        value: {
          height: visibleHeight,
          scale: 1,
          offsetTop: 0,
          addEventListener: (_: string, fn: () => void) => listeners.push(fn),
          removeEventListener: () => {},
        },
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: 800,
      });
      return () => {
        for (const fn of listeners) fn();
      };
    }

    afterEach(() => {
      Reflect.deleteProperty(window, 'visualViewport');
    });

    it('con un campo enfocado y el teclado abierto, deja un relleno del alto del teclado y no mueve la hoja', async () => {
      fakeKeyboard(450);
      const { dialog, host } = mount(true);
      await wait(20);
      const field = document.createElement('input');
      host.querySelector('p')?.after(field);
      field.focus();
      field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await wait(20);
      expect(dialog.dataset.keyboard).toBe('');
      expect(dialog.style.getPropertyValue('--kb')).toBe('350px');
      expect(dialog.style.getPropertyValue('--sheet-shift')).toBe('');
    });

    it('sin campo enfocado no hay relleno aunque el alto visible sea menor', async () => {
      fakeKeyboard(450);
      const { dialog } = mount(true);
      await wait(20);
      expect(dialog.dataset.keyboard).toBeUndefined();
    });

    it('al tocar un campo se enfoca con preventScroll (iOS no desplaza la hoja)', async () => {
      fakeKeyboard(800);
      const { dialog, host } = mount(true);
      await wait(20);
      const field = document.createElement('input');
      host.querySelector('p')?.after(field);
      const focus = vi.spyOn(field, 'focus');
      const touch = (type: string) =>
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          changedTouches: [{ clientX: 5, clientY: 5 } as unknown as Touch],
        });
      field.dispatchEvent(touch('touchstart'));
      const end = touch('touchend');
      field.dispatchEvent(end);
      expect(end.defaultPrevented).toBe(true);
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(dialog.contains(field)).toBe(true);
    });
  });
});
