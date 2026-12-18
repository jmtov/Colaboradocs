// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

/** `coarse` se lee al cargar el módulo: se simula el tipo de puntero antes de importarlo. */
async function mount(coarse: boolean) {
  vi.resetModules();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: coarse && query === '(pointer: coarse)',
  }));
  const { default: CommentComposer } = await import('./CommentComposer');
  const onSubmit = vi.fn(async (_text: string) => true);
  const host = document.createElement('div');
  document.body.append(host);
  disposers.push(
    render(
      () => (
        <CommentComposer
          placeholder="Comenta"
          submitLabel="Enviar"
          people={[]}
          onSubmit={onSubmit}
        />
      ),
      host,
    ),
  );
  const field = host.querySelector('textarea') as HTMLTextAreaElement;
  const type = (value: string) => {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const press = (init: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
      ...init,
    });
    field.dispatchEvent(event);
    return event;
  };
  return { host, field, type, press, onSubmit };
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('CommentComposer: teclado', () => {
  it('Enter envía el texto y vacía el campo', async () => {
    const { field, type, press, onSubmit } = await mount(false);
    type('Hola');
    const event = press({});
    await wait();
    expect(event.defaultPrevented).toBe(true);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Hola');
    expect(field.value).toBe('');
  });

  it('Mayús+Enter es salto de línea: no envía ni lo impide', async () => {
    const { type, press, onSubmit } = await mount(false);
    type('Hola');
    const event = press({ shiftKey: true });
    await wait();
    expect(event.defaultPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('Enter sin texto no envía nada', async () => {
    const { press, onSubmit } = await mount(false);
    press({});
    await wait();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('en pantalla táctil Enter es salto de línea', async () => {
    const { type, press, onSubmit } = await mount(true);
    type('Hola');
    const event = press({});
    await wait();
    expect(event.defaultPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('el botón envía el formulario, también en pantalla táctil', async () => {
    const { host, type, onSubmit } = await mount(true);
    type('Hola');
    await wait();
    (host.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await wait();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('Hola');
  });
});
