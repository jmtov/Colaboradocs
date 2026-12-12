// @vitest-environment happy-dom
import InboxIcon from 'lucide-solid/icons/inbox';
import RefreshIcon from 'lucide-solid/icons/rotate-cw';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StateCard from './StateCard';

afterEach(() => {
  document.body.innerHTML = '';
});

function mount(props: Parameters<typeof StateCard>[0]) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(() => <StateCard {...props} />, host);
  return host;
}

describe('StateCard', () => {
  it('muestra ícono, título, descripción y el botón', () => {
    const onClick = vi.fn();
    const host = mount({
      icon: InboxIcon,
      title: 'Sin conexión',
      description: 'Verás las tareas cuando vuelva la red.',
      action: { label: 'Reintentar', icon: RefreshIcon, onClick },
    });
    expect(host.querySelector('svg')).not.toBeNull();
    expect(host.querySelector('h2')?.textContent).toBe('Sin conexión');
    expect(host.textContent).toContain('Verás las tareas');
    (host.querySelector('button') as HTMLElement).click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('sin descripción ni botón, solo informa', () => {
    const host = mount({ icon: InboxIcon, title: 'Nada por aquí' });
    expect(host.querySelector('p')).toBeNull();
    expect(host.querySelector('button')).toBeNull();
  });

  it('compacta: el título es un párrafo, no un encabezado (no suma al esquema de la página)', () => {
    const host = mount({
      icon: InboxIcon,
      title: 'Ninguna coincide',
      compact: true,
    });
    expect(host.querySelector('h2')).toBeNull();
    expect(host.querySelector('p')?.textContent).toBe('Ninguna coincide');
  });

  it('completa: el título es un encabezado', () => {
    const host = mount({ icon: InboxIcon, title: 'Todavía no hay nada' });
    expect(host.querySelector('h2')?.textContent).toBe('Todavía no hay nada');
  });

  it('con href la acción es un enlace, y un clic normal llama a onClick', () => {
    const onClick = vi.fn();
    const host = mount({
      icon: InboxIcon,
      title: 'No encontramos ese documento',
      action: { label: 'Volver', icon: RefreshIcon, href: '/', onClick },
    });
    const link = host.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/');
    expect(host.querySelector('button')).toBeNull();
    link.click();
    expect(onClick).toHaveBeenCalledOnce();
  });
});
