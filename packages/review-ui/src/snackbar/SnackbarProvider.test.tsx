// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import SnackbarProvider from './SnackbarProvider';
import type { SnackbarApi } from './snackbar.types';
import { useSnackbar } from './useSnackbar';

let snackbar!: SnackbarApi;
function Probe() {
  snackbar = useSnackbar();
  return null;
}

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <SnackbarProvider>
          <Probe />
        </SnackbarProvider>
      ),
      host,
    ),
  );
}

const messages = () =>
  [...document.querySelectorAll('[role="status"], [role="alert"]')].map(
    (element) => [element.getAttribute('role'), element.textContent],
  );

describe('SnackbarProvider', () => {
  it('dibuja los avisos en una sola capa: los errores como alerta, el resto como estado', async () => {
    mount();
    snackbar.success('Documento publicado.');
    snackbar.error('No se pudo subir.');
    await Promise.resolve();
    expect(messages()).toEqual([
      ['status', 'Documento publicado.'],
      ['alert', 'No se pudo subir.'],
    ]);
    expect(document.querySelectorAll('[popover]')).toHaveLength(1);
  });

  it('tocar un aviso lo quita', async () => {
    mount();
    snackbar.show('Hola');
    await Promise.resolve();
    (document.querySelector('[role="status"]') as HTMLElement).click();
    expect(messages()).toEqual([]);
  });

  it('sin proveedor, useSnackbar lo dice', () => {
    expect(() =>
      render(() => <Probe />, document.createElement('div')),
    ).toThrow(/SnackbarProvider/);
  });
});
