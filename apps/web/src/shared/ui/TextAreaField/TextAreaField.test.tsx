// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TextAreaField from './TextAreaField';

const disposers: (() => void)[] = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('TextAreaField', () => {
  it('muestra la etiqueta y el valor, y avisa de lo que se escribe', () => {
    const onInput = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    disposers.push(
      render(
        () => (
          <TextAreaField
            label="Descripción"
            value="Hola"
            maxLength={400}
            onInput={onInput}
          />
        ),
        host,
      ),
    );
    const area = host.querySelector('textarea') as HTMLTextAreaElement;
    expect(host.textContent).toContain('Descripción');
    expect(area.value).toBe('Hola');
    expect(area.maxLength).toBe(400);
    area.value = 'Hola mundo';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onInput).toHaveBeenCalledWith('Hola mundo');
  });

  it('con un error, lo marca en el campo', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    disposers.push(
      render(
        () => (
          <TextAreaField
            label="Definición"
            value=""
            error="Falta"
            onInput={() => {}}
          />
        ),
        host,
      ),
    );
    expect(host.querySelector('textarea')?.getAttribute('aria-invalid')).toBe(
      'true',
    );
    expect(host.textContent).toContain('Falta');
  });
});
