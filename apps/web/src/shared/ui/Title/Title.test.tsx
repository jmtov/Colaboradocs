// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import Title from './Title';

const disposers: (() => void)[] = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

function mount(withIcon: boolean, note?: number | string) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <Title
          icon={withIcon ? (props) => <svg {...props} /> : undefined}
          note={note}
        >
          Fijados
        </Title>
      ),
      host,
    ),
  );
  return host;
}

describe('Title', () => {
  it('muestra el texto, con icono si se le da', () => {
    const host = mount(true);
    expect(host.textContent).toBe('Fijados');
    expect(host.querySelector('svg')).not.toBeNull();
  });

  it('sin icono no pinta ninguno', () => {
    expect(mount(false).querySelector('svg')).toBeNull();
  });

  it('el subtítulo sale aparte, también el cero; sin él no hay nada', () => {
    expect(
      mount(false, 3).querySelector('span span:last-child')?.textContent,
    ).toBe('3');
    expect(mount(false, 0).textContent).toBe('Fijados0');
    expect(mount(false).textContent).toBe('Fijados');
  });
});
