// @vitest-environment happy-dom

import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import LabelBadge from './LabelBadge';

const disposers: (() => void)[] = [];

function mount(props: Parameters<typeof LabelBadge>[0]) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <LabelBadge {...props} />, host));
  return host;
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('LabelBadge', () => {
  it('con icono y color pinta el cuadro con el color por data-label-color', () => {
    const host = mount({ icon: 'shield', color: 'purple' });
    const badge = host.querySelector('[data-label-color]');
    expect(badge?.getAttribute('data-label-color')).toBe('purple');
    expect(badge?.querySelector('svg')).not.toBeNull();
  });

  it('con icono y sin color queda neutro (sin data-label-color)', () => {
    const host = mount({ icon: 'shield', color: null });
    expect(host.querySelector('svg')).not.toBeNull();
    expect(host.querySelector('[data-label-color]')).toBeNull();
  });

  it('sin icono, o con un nombre que ya no existe, no pinta nada', () => {
    expect(mount({ icon: null, color: 'blue' }).innerHTML).toBe('');
    expect(mount({ icon: 'ya-no-existe', color: 'blue' }).innerHTML).toBe('');
  });
});
