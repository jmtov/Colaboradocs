// @vitest-environment happy-dom
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import type { HomeTab } from '@/shared/router/router';
import HomeTabs from './HomeTabs';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('HomeTabs: la raya del tab activo', () => {
  it('hay una sola raya, decorativa, y al cambiar de tab cambia el marcado', () => {
    const [tab, setTab] = createSignal<HomeTab>('documents');
    const host = document.createElement('div');
    document.body.appendChild(host);
    disposers.push(render(() => <HomeTabs tab={tab()} showDecks />, host));
    const nav = host.querySelector('nav') as HTMLElement;
    const lines = nav.querySelectorAll('[data-part="page-tabs-indicator"]');
    expect(lines).toHaveLength(1);
    expect(lines[0]?.getAttribute('aria-hidden')).toBe('true');
    setTab('tasks');
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toContain(
      'Tareas',
    );
  });
});
