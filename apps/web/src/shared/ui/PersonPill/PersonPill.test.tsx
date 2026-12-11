// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PersonPill from './PersonPill';

const disposers: (() => void)[] = [];

function mount(variant?: 'pill' | 'text', onClick = () => {}) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => <PersonPill name="Ana Pérez" variant={variant} onClick={onClick} />,
      host,
    ),
  );
  return host.querySelector('button') as HTMLButtonElement;
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('PersonPill', () => {
  it('muestra el nombre y las iniciales, y avisa al tocarla', () => {
    const onClick = vi.fn();
    const button = mount(undefined, onClick);
    expect(button.textContent).toContain('Ana Pérez');
    expect(button.textContent).toContain('AP');
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('es de caja por omisión y de texto si se pide', () => {
    expect(mount().dataset.variant).toBe('pill');
    expect(mount('text').dataset.variant).toBe('text');
  });
});
