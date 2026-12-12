// @vitest-environment happy-dom

import type { CatalogLabel, LabelGroup } from '@colaboradocs/review-core';
import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LabelsTab from './LabelsTab';

const disposers: (() => void)[] = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function label(id: string, name: string, groupId: string | null): CatalogLabel {
  return { id, name, groupId, description: null, icon: null, color: null };
}

/** El catálogo: `/api/labels` responde lo que diga `labels`; grupos y roles, listas vacías o los grupos dados. */
function stubCatalog(
  labels: () => Promise<Response>,
  groups: LabelGroup[] = [],
) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/labels')) return labels();
      if (url.includes('/api/label-groups')) return json(groups);
      return json([]);
    }),
  );
}

function mountTab() {
  localStorage.setItem(
    'review:session',
    JSON.stringify({
      token: 't',
      reviewer: { id: 'r1', name: 'Ana', isAdmin: false, municipality: null },
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <LabelsTab />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  return host;
}

function wait() {
  return new Promise((resolve) => setTimeout(resolve, 30));
}

function buttonWith(host: HTMLElement, text: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(text),
  );
  if (!found) throw new Error(`No hay botón «${text}»`);
  return found;
}

/** La sección plegable de un grupo (la que tiene `aria-labelledby`), por el texto de su título. */
function sectionTitled(host: HTMLElement, title: string): HTMLElement {
  const found = [...host.querySelectorAll('section[aria-labelledby]')].find(
    (s) => {
      const heading = s.querySelector('h2');
      return heading !== null && heading.textContent?.trim() === title;
    },
  );
  if (!found) throw new Error(`No hay sección «${title}»`);
  return found as HTMLElement;
}

describe('LabelsTab', () => {
  it('mientras llega el catálogo muestra tarjetas vacías y no dice que no hay etiquetas', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    let resolveLabels: (response: Response) => void = () => {};
    stubCatalog(
      () =>
        new Promise<Response>((resolve) => {
          resolveLabels = resolve;
        }),
    );
    const host = mountTab();
    await wait();

    expect(
      host.querySelector('[role="status"][aria-label="Cargando"]'),
    ).not.toBeNull();
    expect(host.querySelectorAll('li')).toHaveLength(6);
    expect(host.textContent).not.toContain('Todavía no hay etiquetas');
    expect(host.textContent).not.toContain('No se pudo cargar');

    resolveLabels(json([]));
    await wait();
  });

  it('con el catálogo vacío dice que todavía no hay etiquetas', async () => {
    stubCatalog(async () => json([]));
    const host = mountTab();
    await wait();

    expect(host.textContent).toContain('Todavía no hay etiquetas');
    expect(
      host.querySelector('[role="status"][aria-label="Cargando"]'),
    ).toBeNull();
  });

  it('si el catálogo no carga dice que no se pudo cargar, no que no hay etiquetas', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    stubCatalog(async () => json({ error: 'boom' }, 500));
    const host = mountTab();
    await wait();

    expect(host.textContent).toContain('No se pudo cargar');
    expect(host.textContent).not.toContain('Todavía no hay etiquetas');
  });

  it('«Reintentar» vuelve a pedir el catálogo y pinta las etiquetas', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    let calls = 0;
    stubCatalog(async () => {
      calls += 1;
      return calls === 1
        ? json({ error: 'boom' }, 500)
        : json([label('l1', 'Inicial', null)]);
    });
    const host = mountTab();
    await wait();
    expect(host.textContent).toContain('No se pudo cargar');

    buttonWith(host, 'Reintentar').click();
    await wait();

    expect(calls).toBe(2);
    expect(host.textContent).toContain('Inicial');
    expect(host.textContent).not.toContain('No se pudo cargar');
  });

  it('reparte las etiquetas en una sección por grupo', async () => {
    stubCatalog(
      async () =>
        json([label('l1', 'Inicial', 'g1'), label('l2', 'Liderazgo', 'g2')]),
      [
        { id: 'g1', name: 'Ciclos' },
        { id: 'g2', name: 'Ejes' },
      ],
    );
    const host = mountTab();
    await wait();

    expect(sectionTitled(host, 'Ciclos').textContent).toContain('Inicial');
    expect(sectionTitled(host, 'Ciclos').textContent).not.toContain(
      'Liderazgo',
    );
    expect(sectionTitled(host, 'Ejes').textContent).toContain('Liderazgo');
    expect(sectionTitled(host, 'Ejes').textContent).not.toContain('Inicial');
  });
});
