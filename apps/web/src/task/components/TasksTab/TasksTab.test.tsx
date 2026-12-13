// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';
import {
  itemLabel,
  menuItem,
  menuItems,
  menuTriggers,
  openMenu,
} from '@/shared/test/openMenus';
import { hasRow, pickOption } from '@/shared/test/pickOption';

const me = {
  id: 'r1',
  name: 'Ana',
  isAdmin: false,
  isAgent: false,
  municipality: null,
};
const LABELS = [
  { id: 'l1', name: 'Línea uno' },
  { id: 'l2', name: 'Línea dos' },
];

function task(id: string, title: string, dueDate: string, extra = {}) {
  return {
    id,
    title,
    documentId: null,
    documentTitle: null,
    blockId: null,
    assigneeId: 'r1',
    assigneeName: 'Ana',
    description: null,
    descriptionText: '',
    assigneeAvatarAt: null,
    assigneeMunicipality: null,
    dueDate,
    doneAt: null,
    status: 'todo',
    labels: [],
    createdById: 'r1',
    createdByName: 'Ana',
    createdAt: '2026-11-01T10:00:00.000Z',
    ...extra,
  };
}

/** Abre la hoja de filtros desde el botón de la barra. */
const openFilters = (host: HTMLElement) =>
  [...host.querySelectorAll('button')]
    .find((item) => item.textContent?.trim().startsWith('Filtros'))
    ?.click();

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

type Calls = { patches: { url: string; body: unknown }[]; deletes: string[] };

/** Los menús de acciones de las tareas: uno por tarea que la persona puede cambiar (editar, borrar o pasar a en curso). */
const menus = (host: HTMLElement) =>
  host.querySelectorAll('button[aria-label^="Acciones de la tarea"]');

/** Cuántas veces está la opción, abriendo los menús uno por uno. */
const menuCount = (host: HTMLElement, label: string) =>
  menuTriggers(host)
    .flatMap((trigger) => menuItems(openMenu(trigger)))
    .filter((item) => itemLabel(item) === label).length;

function fakeApi(initial: object[], team: object[] = []) {
  const calls: Calls = { patches: [], deletes: [] };
  let tasks = [...initial] as { id: string; doneAt: string | null }[];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      const method = init?.method ?? 'GET';
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') return json([]);
      if (url === '/api/tasks' && method === 'GET') return json(tasks);
      if (url === '/api/tasks?scope=team') return json(team);
      if (url === '/api/labels') return json(LABELS);
      if (url === '/api/people/r2/avatar') {
        return new Response(new Blob(['x'], { type: 'image/png' }), {
          status: 200,
        });
      }
      if (url.startsWith('/api/tasks/') && method === 'PATCH') {
        const body = JSON.parse(String(init?.body));
        calls.patches.push({ url, body });
        const id = url.split('/').at(-1);
        tasks = tasks.map((item) => {
          if (item.id !== id) return item;
          if (body.done === undefined) return { ...item, ...body };
          return {
            ...item,
            status: body.done ? 'done' : 'todo',
            doneAt: body.done ? '2026-11-19T12:00:00.000Z' : null,
          };
        });
        return json(tasks.find((item) => item.id === id));
      }
      if (url.startsWith('/api/tasks/') && method === 'DELETE') {
        calls.deletes.push(url);
        tasks = tasks.filter((item) => item.id !== url.split('/').at(-1));
        return new Response(null, { status: 204 });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

beforeEach(() => {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/tareas');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

const titles = (host: HTMLElement) =>
  [...host.querySelectorAll('li [class*="title"]')].map(
    (item) => item.textContent,
  );
const groupTitles = (host: HTMLElement) =>
  // sin los de una hoja: al cerrarse sigue montada, sin verse, mientras dura su salida
  [...host.querySelectorAll('h2')]
    .filter((item) => !item.closest('dialog'))
    .map((item) => item.textContent);

const byText = (text: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].filter((item) =>
    item.textContent?.trim().startsWith(text),
  );
/** Elige la vista (grupo y/o disposición) desde la hoja de Filtros; por omisión es por estado y en columnas. */
async function pickView(
  host: HTMLElement,
  view: {
    grouping?: 'Por estado' | 'Por fecha';
    layout?: 'Lista' | 'Columnas';
  },
) {
  byText('Filtros', host)[0]?.click();
  await wait(80);
  if (view.grouping) await pickOption('Agrupar', view.grouping);
  if (view.layout) await pickOption('Vista', view.layout);
  byText('Aplicar').at(-1)?.click();
  await wait(80);
}

describe('Tareas', () => {
  it('muestra las tareas por grupo: vencidas, esta semana, más adelante y hechas', async () => {
    const today = new Date();
    const iso = (days: number) => {
      const date = new Date(today);
      date.setDate(date.getDate() + days);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    };
    fakeApi([
      task('a', 'Vieja', iso(-3)),
      task('b', 'De la semana', iso(2)),
      task('c', 'Lejana', iso(60)),
      task('d', 'Cerrada', iso(-10), {
        doneAt: '2026-11-01T00:00:00.000Z',
        status: 'done',
      }),
    ]);
    const host = mount();
    await wait(200);
    await pickView(host, { grouping: 'Por fecha', layout: 'Lista' });
    expect(
      host.querySelector('nav [aria-current="page"]')?.textContent,
    ).toContain('Tareas');
    expect(groupTitles(host).map((t) => t?.replace(/\d+$/, ''))).toEqual([
      'Vencidas',
      'Esta semana',
      'Más adelante',
      'Hechas',
    ]);
    expect(titles(host)).toEqual([
      'Vieja',
      'De la semana',
      'Lejana',
      'Cerrada',
    ]);
    expect(host.textContent).toContain('Vencida');
  });

  it('sin tareas lo dice y ofrece crear una', async () => {
    fakeApi([]);
    const host = mount();
    await wait(200);
    expect(host.textContent).toContain('No tienes tareas');
    expect(host.textContent).toContain('Nueva tarea');
  });

  it('marcar una tarea la manda a «Hechas» y reabrirla la devuelve', async () => {
    const calls = fakeApi([task('a', 'Escribir', '2099-01-01')]);
    const host = mount();
    await wait(200);
    await pickView(host, { grouping: 'Por fecha', layout: 'Lista' });
    host
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Marcar como hecha"]',
      )
      ?.click();
    await wait(200);
    expect(calls.patches[0]).toMatchObject({
      url: '/api/tasks/a',
      body: { done: true },
    });
    expect(groupTitles(host).map((t) => t?.replace(/\d+$/, ''))).toEqual([
      'Hechas',
    ]);
    host
      .querySelector<HTMLButtonElement>('button[aria-label="Reabrir la tarea"]')
      ?.click();
    await wait(200);
    expect(calls.patches[1]?.body).toEqual({ done: false });
    expect(groupTitles(host).map((t) => t?.replace(/\d+$/, ''))).toEqual([
      'Más adelante',
    ]);
  });

  it('solo ofrece eliminar las que creó la persona (o todas si es admin), con confirmación', async () => {
    const calls = fakeApi([
      task('a', 'Mía', '2099-01-01'),
      task('b', 'De otra persona', '2099-01-02', { createdById: 'r9' }),
    ]);
    const host = mount();
    await wait(200);
    // Las dos tienen menú (la persona puede pasar a en curso las dos); eliminar, solo la suya.
    expect(menus(host)).toHaveLength(2);
    expect(menuCount(host, 'Eliminar')).toBe(1);
    menuItem('Eliminar', host)?.click();
    await wait(50);
    // pide confirmar antes de borrar
    expect(calls.deletes).toEqual([]);
    const confirm = [
      ...document.querySelectorAll<HTMLButtonElement>('dialog[open] button'),
    ].find((item) => item.textContent?.trim() === 'Eliminar');
    confirm?.click();
    await wait(200);
    expect(calls.deletes).toEqual(['/api/tasks/a']);
    expect(titles(host)).toEqual(['De otra persona']);
  });

  it('la fila no muestra la descripción y tocar el título abre el detalle completo', async () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Primera línea' }],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'punto uno' }],
                },
              ],
            },
          ],
        },
      ],
    };
    fakeApi([
      task('a', 'Con detalle', '2099-01-01', {
        description: doc as never,
        descriptionText: 'Primera línea\n\n- punto uno',
      }),
      task('b', 'De otra persona', '2099-01-02', { createdById: 'r9' }),
    ]);
    const host = mount();
    await wait(200);
    expect(host.textContent).not.toContain('Primera línea');
    (host.querySelector('li button[data-text]') as HTMLElement).click();
    await wait(300);
    const dialog = document.body.querySelector('dialog[open]');
    expect(dialog?.querySelector('ul li')?.textContent).toBe('punto uno');
    const buttons = [...(dialog?.querySelectorAll('button') ?? [])].map((b) =>
      b.textContent?.trim(),
    );
    expect(buttons).toContain('Editar');
  });

  it('«Vencida» va en una pestaña sobre el borde, el título es un botón de texto y la fila no muestra el documento', async () => {
    fakeApi([
      task('a', 'Atrasada', '2000-01-01', {
        documentId: 'd1',
        documentTitle: 'Acta de noviembre',
      }),
      task('b', 'Futura', '2099-01-01'),
    ]);
    const host = mount();
    await wait(200);
    const rows = [...host.querySelectorAll('li')].filter((li) =>
      li.querySelector('[class*="title"]'),
    );
    const tabs = rows.map(
      (li) => li.querySelector('[class*="tab"]')?.textContent ?? null,
    );
    expect(tabs).toEqual(['Vencida', null]);
    // la meta ya no lleva el chip ni el documento
    expect(host.textContent).not.toContain('Acta de noviembre');
    expect(
      rows[0]?.querySelector('[class*="meta"]')?.textContent,
    ).not.toContain('Vencida');
    expect(
      rows[0]?.querySelector('button[data-text]')?.hasAttribute('data-flat'),
    ).toBe(true);
    // en el detalle sí está, como enlace
    const openTitle = rows[0]?.querySelector<HTMLElement>('button[data-text]');
    openTitle?.click();
    await wait(300);
    const link = [
      ...document.body.querySelectorAll('dialog[open] button'),
    ].find((b) => b.textContent?.trim() === 'Acta de noviembre') as HTMLElement;
    expect(link).toBeDefined();
    link.click();
    await wait(300);
    expect(window.location.pathname).toContain('/d1');
  });

  it('en «Equipo» el nombre de la persona abre su información, y en el detalle también', async () => {
    fakeApi(
      [],
      [
        task('b', 'Del equipo', '2099-01-01', {
          assigneeId: 'r2',
          assigneeName: 'Luis Mora',
          assigneeMunicipality: 'La Ceja',
          createdById: 'r9',
        }),
      ],
    );
    window.history.replaceState(null, '', '/tareas?vista=equipo');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const host = mount();
    await wait(300);
    const who = [
      ...host.querySelectorAll<HTMLElement>('li button[data-text]'),
    ].find((b) => b.textContent?.trim() === 'Luis Mora');
    expect(who).toBeDefined();
    who?.click();
    await wait(300);
    const sheet = document.body.querySelector('dialog[open]');
    expect(sheet?.textContent).toContain('La Ceja');
    expect(sheet?.textContent).toContain('Persona');
  });

  it('en «Equipo» la persona lleva su imagen (se pide una vez); sin imagen, sus iniciales', async () => {
    // una subclase y no un objeto suelto: la imagen necesita `new URL()` para no dar error
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = () => 'blob:foto';
        static revokeObjectURL = () => {};
      },
    );
    fakeApi(
      [],
      [
        task('b', 'Con foto', '2099-01-01', {
          assigneeId: 'r2',
          assigneeName: 'Luis Mora',
          assigneeAvatarAt: '2026-12-01T10:00:00.000Z',
          createdById: 'r9',
        }),
        task('c', 'Sin foto', '2099-01-02', {
          assigneeId: 'r3',
          assigneeName: 'Rosa Gil',
          createdById: 'r9',
        }),
      ],
    );
    window.history.replaceState(null, '', '/tareas?vista=equipo');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const host = mount();
    await wait(400);
    const people = [...host.querySelectorAll('li [class*="person"]')];
    expect(people).toHaveLength(2);
    expect(people[0]?.querySelector('img')?.getAttribute('src')).toBe(
      'blob:foto',
    );
    expect(people[1]?.querySelector('img')).toBeNull();
    expect(people[1]?.textContent).toContain('RG');
  });

  it('por etiqueta reparte en una sección por etiqueta y «Sin etiqueta», y la tarjeta ya no repite la etiqueta', async () => {
    fakeApi([
      task('a', 'Uno', '2099-01-01', { labels: [LABELS[0]] }),
      task('b', 'Dos', '2099-01-02', { labels: [LABELS[1]] }),
      task('c', 'Tres', '2099-01-03', { labels: [LABELS[0]] }),
      task('d', 'Cuatro', '2099-01-04'),
    ]);
    const host = mount();
    await wait(200);
    expect(host.querySelector('li')?.textContent).not.toContain(
      'sin etiquetar',
    );
    openFilters(host);
    await wait(80);
    await pickOption('Agrupar', 'Por etiqueta');
    document
      .querySelectorAll<HTMLButtonElement>('dialog[open] button')
      .forEach((b) => {
        if (b.textContent?.trim() === 'Aplicar') b.click();
      });
    await wait(80);
    expect(groupTitles(host).map((t) => t?.replace(/\d+$/, ''))).toEqual([
      'Línea uno',
      'Línea dos',
      'Sin etiqueta',
    ]);
    // el nombre de la etiqueta es el título de la sección: la tarjeta no lo repite
    expect(host.querySelector('li [class*="tags"]')).toBeNull();
  });

  it('la vista «Columnas» pone cada grupo en una columna (solo lectura) y «Lista» las vuelve a apilar', async () => {
    fakeApi([task('a', 'Uno', '2099-01-01'), task('b', 'Dos', '2000-01-01')]);
    const host = mount();
    await wait(200);
    const layout = () =>
      host.querySelector('[class*="sections"]')?.getAttribute('data-layout');
    // por omisión: por estado y en columnas
    expect(layout()).toBe('columns');
    expect(groupTitles(host).map((t) => t?.replace(/\d+$/, ''))).toEqual([
      'Por hacer',
      'En curso',
      'Hechas',
    ]);
    await pickView(host, { grouping: 'Por fecha' });
    expect(layout()).toBe('columns');
    // las columnas de fecha se ven aunque algunas no tengan tareas
    expect(groupTitles(host).map((t) => t?.replace(/\d+$/, ''))).toEqual([
      'Vencidas',
      'Esta semana',
      'Más adelante',
      'Sin fecha',
      'Hechas',
    ]);
    expect(host.textContent).toContain('Sin tareas');
    openFilters(host);
    await wait(80);
    await pickOption('Vista', 'Lista');
    [...document.querySelectorAll<HTMLButtonElement>('dialog[open] button')]
      .find((b) => b.textContent?.trim() === 'Aplicar')
      ?.click();
    await wait(80);
    expect(layout()).toBe('list');
  });

  it('solo ofrece editar las que creó la persona, y el cambio se ve en la lista', async () => {
    const calls = fakeApi([
      task('a', 'Mía', '2099-01-01'),
      task('b', 'De otra persona', '2099-01-02', { createdById: 'r9' }),
    ]);
    const host = mount();
    await wait(200);
    expect(menus(host)).toHaveLength(2);
    expect(menuCount(host, 'Editar')).toBe(1);
    menuItem('Editar', host)?.click();
    await wait(300);
    const title = document.body.querySelector(
      'dialog[open] input',
    ) as HTMLInputElement;
    expect(title.value).toBe('Mía');
    title.value = 'Mía, ajustada';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    const save = [...document.body.querySelectorAll('button')]
      .filter((item) => item.textContent?.trim() === 'Guardar')
      .at(-1);
    save?.click();
    await wait(300);
    expect(calls.patches[0]).toEqual({
      url: '/api/tasks/a',
      body: { title: 'Mía, ajustada' },
    });
    expect(titles(host)).toContain('Mía, ajustada');
  });

  it('las etiquetas de una tarea se eligen en un cajón con casillas: se muestran todas y al editar se manda la lista completa', async () => {
    const calls = fakeApi([
      task('a', 'Con una', '2099-01-01', { labels: [LABELS[0]] }),
    ]);
    const host = mount();
    await wait(200);
    // la fila ya no lleva etiquetas: están en el detalle, y se filtra o agrupa por ellas
    expect(host.querySelector('li')?.textContent).not.toContain('Línea uno');
    menuItem('Editar', host)?.click();
    await wait(300);
    const dialogs = () => [...document.body.querySelectorAll('dialog[open]')];
    const row = [...(dialogs()[0]?.querySelectorAll('button') ?? [])].find(
      (item) => item.textContent?.includes('Línea uno'),
    );
    // La fila de la tarea resume lo elegido y abre el cajón; ahí no hay botones de etiqueta sueltos.
    expect(row).toBeDefined();
    row?.click();
    await wait(300);
    const box = (name: string) =>
      [...(dialogs().at(-1)?.querySelectorAll('label') ?? [])]
        .find((item) => item.textContent?.trim() === name)
        ?.querySelector('input');
    expect(box('Línea uno')?.checked).toBe(true);
    expect(box('Línea dos')?.checked).toBe(false);
    box('Línea dos')?.click();
    await wait(20);
    const press = (text: string) =>
      [...document.body.querySelectorAll('button')]
        .filter((item) => item.textContent?.trim().startsWith(text))
        .at(-1)
        ?.click();
    press('Aplicar');
    await wait(300);
    // Cerrado el cajón, la fila de la tarea ya muestra las dos.
    expect(dialogs()[0]?.textContent).toContain('Línea uno, Línea dos');
    press('Guardar');
    await wait(300);
    const body = calls.patches[0]?.body as { labelIds: string[] };
    expect(calls.patches[0]?.url).toBe('/api/tasks/a');
    expect([...body.labelIds].sort()).toEqual(['l1', 'l2']);
  });

  it('cerrar el cajón de etiquetas sin guardar no cambia las de la tarea', async () => {
    const calls = fakeApi([
      task('a', 'Con una', '2099-01-01', { labels: [LABELS[0]] }),
    ]);
    const host = mount();
    await wait(200);
    menuItem('Editar', host)?.click();
    await wait(300);
    const dialogs = () => [...document.body.querySelectorAll('dialog[open]')];
    [...(dialogs()[0]?.querySelectorAll('button') ?? [])]
      .find((item) => item.textContent?.includes('Línea uno'))
      ?.click();
    await wait(300);
    [...(dialogs().at(-1)?.querySelectorAll('label') ?? [])]
      .find((item) => item.textContent?.trim() === 'Línea dos')
      ?.querySelector('input')
      ?.click();
    [...document.body.querySelectorAll('button')]
      .filter((item) => item.textContent?.trim() === 'Cerrar')
      .at(-1)
      ?.click();
    await wait(300);
    [...document.body.querySelectorAll('button')]
      .filter((item) => item.textContent?.trim().startsWith('Guardar'))
      .at(-1)
      ?.click();
    await wait(300);
    expect(calls.patches).toEqual([]);
  });

  describe('buscar y filtrar', () => {
    const buttonByText = (root: ParentNode, text: string) =>
      [...root.querySelectorAll('button')].find((item) =>
        item.textContent?.trim().startsWith(text),
      );

    const withDocuments = () =>
      fakeApi([
        task('a', 'Llamar a Juan', '2099-01-01', {
          documentId: 'votacion',
          documentTitle: 'Votación general',
        }),
        task('b', 'Escribir el acta', '2099-01-02', {
          documentId: 'comms',
          documentTitle: 'Comunicaciones',
        }),
        task('c', 'Revisar la agenda', '2099-01-03', {
          documentId: 'plan',
          documentTitle: 'Plan 2027',
        }),
        task('d', 'Suelta', '2099-01-04'),
      ]);

    it('el buscador filtra por el título de la tarea o el de su documento, sin tildes', async () => {
      withDocuments();
      const host = mount();
      await wait(200);
      const input = host.querySelector<HTMLInputElement>(
        'input[type="search"]',
      );
      if (!input) throw new Error('falta el buscador');
      input.value = 'votacion';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await wait();
      expect(titles(host)).toEqual(['Llamar a Juan']);
      input.value = 'ACTA';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await wait();
      expect(titles(host)).toEqual(['Escribir el acta']);
    });

    it('si ninguna tarea coincide, «Quitar el filtro» las devuelve', async () => {
      withDocuments();
      const host = mount();
      await wait(200);
      const input = host.querySelector<HTMLInputElement>(
        'input[type="search"]',
      );
      if (!input) throw new Error('falta el buscador');
      // En columnas siempre hay secciones (vacías): el aviso sale en lista y por fecha.
      await pickView(host, { grouping: 'Por fecha', layout: 'Lista' });
      input.value = 'zzzz';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await wait();
      expect(host.textContent).toContain('Ninguna tarea coincide');
      expect(titles(host)).toEqual([]);
      buttonByText(host, 'Quitar el filtro')?.click();
      await wait();
      expect(host.textContent).not.toContain('Ninguna tarea coincide');
      expect(titles(host)).toHaveLength(4);
    });

    it('los documentos se eligen en una hoja aparte, con casillas, y el botón de la barra los quita', async () => {
      withDocuments();
      const host = mount();
      await wait(200);
      expect(titles(host)).toHaveLength(4);
      // solo en hojas abiertas: la que se cerró sigue montada mientras dura su salida
      const last = (text: string) =>
        [...document.querySelectorAll('dialog[open] button')]
          .filter((item) => item.textContent?.trim().startsWith(text))
          .at(-1) as HTMLButtonElement | undefined;
      buttonByText(host, 'Filtros')?.click();
      await wait(80);
      // La hoja de filtros solo muestra una fila; los documentos están en otra hoja.
      expect(document.querySelectorAll('input[type="checkbox"]')).toHaveLength(
        0,
      );
      [
        ...document.querySelectorAll<HTMLButtonElement>(
          'dialog[open] button[aria-haspopup="dialog"]',
        ),
      ]
        .find((item) =>
          item
            .querySelector('[data-part="field-row-label"]')
            ?.textContent?.startsWith('Documentos'),
        )
        ?.click();
      await wait(80);
      const checkboxes = () => [
        ...document.querySelectorAll<HTMLInputElement>(
          'input[type="checkbox"]',
        ),
      ];
      expect(checkboxes()).toHaveLength(3);
      checkboxes()[0]?.click();
      checkboxes()[2]?.click();
      last('Aplicar')?.click();
      await wait(80);
      last('Aplicar')?.click();
      await wait(80);
      expect(titles(host)).toHaveLength(2);
      const chip = host.querySelector('[aria-label^="Quitar el filtro"]');
      expect(chip?.textContent).toContain('2 documentos');
      (chip as HTMLElement).click();
      await wait();
      expect(titles(host)).toHaveLength(4);
    });

    it('ya no hay selector de documento en la barra', async () => {
      withDocuments();
      const host = mount();
      await wait(200);
      expect(host.querySelector('select')).toBeNull();
    });
  });
});

describe('Tareas: estado, etiqueta y equipo', () => {
  /** Agrupa por estado o por fecha desde la hoja de Filtros. */
  async function groupBy(host: HTMLElement, text: 'Por estado' | 'Por fecha') {
    byText('Filtros', host)[0]?.click();
    await wait(80);
    await pickOption('Agrupar', text);
    byText('Aplicar').at(-1)?.click();
    await wait(80);
  }
  const teamTab = (host: HTMLElement) =>
    host.querySelector<HTMLAnchorElement>(
      'nav[aria-label="De quién son las tareas"] a[href$="vista=equipo"]',
    );
  const sectionTitles = (host: HTMLElement) =>
    groupTitles(host).map((t) => t?.replace(/\d+$/, ''));

  it('el orden de las columnas por estado se cambia desde Filtros', async () => {
    fakeApi([
      task('a', 'Uno', '2099-01-01'),
      task('b', 'Dos', '2099-01-02', { status: 'doing' }),
    ]);
    const host = mount();
    await wait(200);
    await pickView(host, { layout: 'Lista' });
    expect(sectionTitles(host)).toEqual(['Por hacer', 'En curso']);
    openFilters(host);
    await wait(80);
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        'dialog[open] button[aria-haspopup="dialog"]',
      ),
    ]
      .find((item) =>
        item.closest('label')?.textContent?.startsWith('Orden de las columnas'),
      )
      ?.click();
    await wait(80);
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Subir «En curso»"]')
      ?.click();
    await wait();
    byText('Listo').at(-1)?.click();
    await wait(80);
    byText('Aplicar').at(-1)?.click();
    await wait(80);
    expect(sectionTitles(host)).toEqual(['En curso', 'Por hacer']);
  });

  it('la fila no muestra etiquetas ni el estado (el estado se ve en el menú y al agrupar por estado)', async () => {
    fakeApi([
      task('a', 'Con etiqueta', '2099-01-01', { labels: [LABELS[0]] }),
      task('b', 'En marcha', '2099-01-02', { status: 'doing' }),
    ]);
    const host = mount();
    await wait(200);
    const rows = [...host.querySelectorAll('li')];
    expect(rows[0]?.textContent).not.toContain('Línea uno');
    expect(rows[1]?.textContent).not.toContain('En curso');
  });
  it('«Cambiar estado» → «En curso» manda solo el estado, y la tarea sube al grupo En curso (por estado)', async () => {
    const calls = fakeApi([
      task('a', 'Una', '2099-01-01'),
      task('b', 'Otra', '2099-01-02'),
    ]);
    const host = mount();
    await wait(200);
    await pickView(host, { layout: 'Lista' });
    expect(sectionTitles(host)).toEqual(['Por hacer']);
    menuItem('Cambiar estado', host)?.click();
    await wait(50);
    // el submenú es otro panel en el mismo botón
    menuItems(
      document
        .querySelectorAll('[data-part="menu"]')
        .item(document.querySelectorAll('[data-part="menu"]').length - 1),
    )
      .find((item) => itemLabel(item) === 'En curso')
      ?.click();
    await wait(200);
    expect(calls.patches[0]).toEqual({
      url: '/api/tasks/a',
      body: { status: 'doing' },
    });
    expect(sectionTitles(host)).toEqual(['Por hacer', 'En curso']);
  });

  it('por estado reparte en curso, por hacer y hechas; por fecha vuelve a lo de antes', async () => {
    fakeApi([
      task('a', 'Pendiente', '2099-01-03'),
      task('b', 'En marcha', '2099-01-02', { status: 'doing' }),
      task('c', 'Lista', '2099-01-01', {
        status: 'done',
        doneAt: '2026-11-01T00:00:00.000Z',
      }),
    ]);
    const host = mount();
    await wait(200);
    await pickView(host, { layout: 'Lista' });
    expect(sectionTitles(host)).toEqual(['Por hacer', 'En curso', 'Hechas']);
    await groupBy(host, 'Por fecha');
    expect(sectionTitles(host)).toEqual(['Más adelante', 'Hechas']);
  });

  it('el equipo se pide al elegirlo, muestra de quién es cada tarea y solo deja cambiar las propias', async () => {
    const mine = task('a', 'Mía', '2099-01-01');
    const theirs = task('b', 'De Luis', '2099-01-02', {
      assigneeId: 'r2',
      assigneeName: 'Luis',
      createdById: 'r2',
    });
    fakeApi([mine], [mine, theirs]);
    const host = mount();
    await wait(200);
    expect(titles(host)).toEqual(['Mía']);
    teamTab(host)?.click();
    await wait(200);
    expect(titles(host)).toEqual(['Mía', 'De Luis']);
    expect(host.textContent).toContain('Luis');
    // En columnas por estado no hay marca (la columna ya lo dice); en lista, sí.
    expect(host.querySelectorAll('li button[aria-pressed]')).toHaveLength(0);
    await pickView(host, { layout: 'Lista' });
    // La de otra persona se ve, pero la marca no responde; su menú solo ofrece «Asignármela».
    const checks = [
      ...host.querySelectorAll<HTMLButtonElement>('li button[aria-pressed]'),
    ];
    expect(checks.map((item) => item.disabled)).toEqual([false, true]);
    expect(menus(host)).toHaveLength(2);
  });

  it('Equipo es la misma ruta con ?vista=equipo: el enlace la pone, y entrar con ella abre el equipo', async () => {
    const mine = task('a', 'Mía', '2099-01-01');
    const theirs = task('b', 'De Luis', '2099-01-02', {
      assigneeId: 'r2',
      createdById: 'r2',
    });
    fakeApi([mine], [mine, theirs]);
    const host = mount();
    await wait(200);
    teamTab(host)?.click();
    await wait(200);
    expect(window.location.pathname + window.location.search).toBe(
      '/tareas?vista=equipo',
    );
    const current = host.querySelector(
      'nav[aria-label="De quién son las tareas"] [aria-current="page"]',
    );
    expect(current?.textContent).toBe('Equipo2');
    // Recargar con el parámetro abre el equipo directo.
    for (const dispose of disposers.splice(0)) dispose();
    document.body.innerHTML = '';
    const again = mount();
    await wait(200);
    expect(titles(again)).toEqual(['Mía', 'De Luis']);
  });

  it('Mías y Equipo dicen cuántas tareas pendientes tienen, sin contar las hechas', async () => {
    const mine = task('a', 'Mía', '2099-01-01');
    const done = task('c', 'Hecha', '2099-01-03', {
      status: 'done',
      doneAt: '2026-11-01T00:00:00.000Z',
    });
    const theirs = task('b', 'De Luis', '2099-01-02', {
      assigneeId: 'r2',
      createdById: 'r2',
    });
    fakeApi([mine, done], [mine, done, theirs]);
    const host = mount();
    await wait(200);
    const labels = [
      ...host.querySelectorAll('nav[aria-label="De quién son las tareas"] a'),
    ].map((link) => link.textContent);
    expect(labels).toEqual(['Mías1', 'Equipo2']);
  });

  it('el equipo sin tareas lo dice', async () => {
    fakeApi([task('a', 'Mía', '2099-01-01')], []);
    const host = mount();
    await wait(200);
    teamTab(host)?.click();
    await wait(200);
    expect(host.textContent).toContain('El equipo no tiene tareas');
  });

  it('se filtra por etiqueta y por estado desde la hoja de filtros, y el botón de la barra los quita', async () => {
    fakeApi([
      task('a', 'Uno', '2099-01-01', { labels: [LABELS[0]] }),
      task('b', 'Dos', '2099-01-02', { labels: [LABELS[1]], status: 'doing' }),
      task('c', 'Tres', '2099-01-03', { labels: [LABELS[0]], status: 'doing' }),
    ]);
    const host = mount();
    await wait(200);
    byText('Filtros', host)[0]?.click();
    await wait(80);
    const last = (text: string) => byText(text).at(-1);
    await pickOption('Etiqueta', 'Línea uno');
    await pickOption('Estado', 'En curso');
    last('Aplicar')?.click();
    await wait(80);
    expect(titles(host)).toEqual(['Tres']);
    const chip = host.querySelector('[aria-label^="Quitar el filtro"]');
    expect(chip?.textContent).toContain('Línea uno');
    expect(chip?.textContent).toContain('En curso');
    (chip as HTMLElement).click();
    await wait(50);
    expect(titles(host)).toHaveLength(3);
  });

  it('sin etiquetas definidas, la hoja de filtros no ofrece ese grupo', async () => {
    fakeApi([task('a', 'Uno', '2099-01-01')]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (body: unknown) => new Response(JSON.stringify(body));
        if (url === '/api/space') return json({ name: 'Mi espacio' });
        if (url === '/api/documents') return json([]);
        if (url === '/api/tasks') return json([task('a', 'Uno', '2099-01-01')]);
        if (url === '/api/labels') return json([]);
        return new Response('{}', { status: 404 });
      }),
    );
    const host = mount();
    await wait(200);
    byText('Filtros', host)[0]?.click();
    await wait(80);
    expect(hasRow('Etiqueta')).toBe(false);
    expect(hasRow('Estado')).toBe(true);
  });
});
