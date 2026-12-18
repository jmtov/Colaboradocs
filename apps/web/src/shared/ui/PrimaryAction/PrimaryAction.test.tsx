// @vitest-environment happy-dom

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PrimaryAction from './PrimaryAction';

const Icon = () => <svg data-testid="icon" />;
const disposers: (() => void)[] = [];

function mount(props: Parameters<typeof PrimaryAction>[0]) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <PrimaryAction {...props} />, host));
  return host;
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

describe('PrimaryAction', () => {
  it('muestra el texto y su ícono; sin `label`, el nombre accesible es el texto', () => {
    const host = mount({ icon: Icon, text: 'Editar', onClick: () => {} });
    const button = host.querySelector('button');
    expect(button?.textContent).toBe('Editar');
    expect(button?.getAttribute('aria-label')).toBe('Editar');
    expect(button?.querySelector('svg')).not.toBeNull();
  });

  it('con `label`, el nombre accesible y el tooltip dicen más que el texto', () => {
    const host = mount({
      icon: Icon,
      text: 'Editar',
      label: 'Editar el documento',
      onClick: () => {},
    });
    const button = host.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('Editar el documento');
    expect(button?.getAttribute('title')).toBe('Editar el documento');
  });

  it('sin `href`, llama a onClick; deshabilitado, no', () => {
    const onClick = vi.fn();
    const host = mount({ icon: Icon, text: 'Publicar', onClick });
    host.querySelector('button')?.click();
    expect(onClick).toHaveBeenCalledOnce();

    const off = vi.fn();
    const disabled = mount({
      icon: Icon,
      text: 'Publicar',
      disabled: true,
      onClick: off,
    });
    disabled.querySelector('button')?.click();
    expect(off).not.toHaveBeenCalled();
  });

  it('con `href` es un enlace y navega a él', () => {
    const onClick = vi.fn();
    const host = mount({
      icon: Icon,
      text: 'Editar',
      href: '/d/mi-doc/editar',
      onClick,
    });
    const link = host.querySelector('a');
    expect(link?.getAttribute('href')).toBe('/d/mi-doc/editar');
    link?.click();
    expect(window.location.pathname).toBe('/d/mi-doc/editar');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('el texto va en su propio elemento, para poder ocultarlo en el celular', () => {
    const host = mount({ icon: Icon, text: 'Editar', onClick: () => {} });
    const text = host.querySelector('[class*="text"]');
    expect(text?.textContent).toBe('Editar');
    expect(text?.className).toContain('text');
  });

  // happy-dom no evalúa media queries: se prueba que el CSS lo declare.
  it('en el celular (hasta 560px) el CSS oculta el texto y deja solo el ícono, sin hueco', () => {
    const css = readFileSync(
      join(import.meta.dirname, 'PrimaryAction.module.css'),
      'utf8',
    );
    const media = /@media\s*\(width\s*<=\s*560px\)\s*\{([\s\S]*)\}\s*$/.exec(
      css,
    )?.[1];
    expect(media).toBeDefined();
    expect(media).toMatch(/\.text\s*\{[^}]*display:\s*none/);
    expect(media).toMatch(/\.action\s*\{[^}]*gap:\s*0/);
    // Fuera de la media query, el texto se ve.
    const outside = css.replace(/@media[\s\S]*$/, '');
    expect(outside).not.toMatch(/display:\s*none/);
  });
});
