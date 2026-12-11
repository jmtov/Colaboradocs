// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import {
  deckPath,
  documentPath,
  editPath,
  labelPath,
  legacyRedirect,
  navigate,
  pathname,
  resolveRoute,
  search,
  settingsPath,
  skipsPageTransition,
  slideFromSearch,
  TASKS_PATH,
  TASKS_TEAM_PATH,
  tasksScopeFromSearch,
  withSlide,
} from './router';

describe('resolveRoute', () => {
  it('/p/<id> abre una presentación', () => {
    expect(resolveRoute('/p/charla')).toEqual({ kind: 'deck', id: 'charla' });
    expect(resolveRoute('/p/charla/')).toEqual({ kind: 'deck', id: 'charla' });
    expect(resolveRoute('/p/charla/editar')).toEqual({
      kind: 'deck-edit',
      id: 'charla',
    });
    expect(resolveRoute('/p/a/b')).toEqual({ kind: 'missing' });
    expect(deckPath('mi charla')).toBe('/p/mi%20charla');
  });

  it('/etiquetas/<id> abre la página de esa etiqueta; /etiquetas a secas sigue siendo la antigua', () => {
    expect(resolveRoute('/etiquetas/salud')).toEqual({
      kind: 'label',
      id: 'salud',
    });
    expect(resolveRoute('/etiquetas/salud/')).toEqual({
      kind: 'label',
      id: 'salud',
    });
    expect(resolveRoute('/etiquetas/a/b')).toEqual({ kind: 'missing' });
    expect(resolveRoute('/etiquetas/%E0%A4%A')).toEqual({ kind: 'missing' });
    expect(labelPath('una etiqueta')).toBe('/etiquetas/una%20etiqueta');
    expect(legacyRedirect('/etiquetas')).toBeUndefined();
    expect(legacyRedirect('/etiquetas/salud')).toBeUndefined();
  });

  it('/ es la home', () => {
    expect(resolveRoute('/')).toEqual({ kind: 'home' });
    expect(resolveRoute('')).toEqual({ kind: 'home' });
  });

  it('/tareas es «Mis tareas», con o sin barra final', () => {
    expect(resolveRoute('/tareas')).toEqual({ kind: 'tasks' });
    expect(resolveRoute('/tareas/')).toEqual({ kind: 'tasks' });
  });

  it('/d/<id> abre ese documento, con o sin barra final', () => {
    expect(resolveRoute('/d/principios')).toEqual({
      kind: 'document',
      id: 'principios',
    });
    expect(resolveRoute('/d/principios/')).toEqual({
      kind: 'document',
      id: 'principios',
    });
  });

  it('/d/<id>/editar abre el editor de ese documento', () => {
    expect(resolveRoute('/d/principios/editar')).toEqual({
      kind: 'edit',
      id: 'principios',
    });
    expect(resolveRoute('/d/mi%20doc/editar/')).toEqual({
      kind: 'edit',
      id: 'mi doc',
    });
    expect(editPath('mi doc')).toBe('/d/mi%20doc/editar');
    expect(resolveRoute('/d/principios/otra')).toEqual({ kind: 'missing' });
  });

  it('decodifica el id', () => {
    expect(resolveRoute('/d/mi%20doc')).toEqual({
      kind: 'document',
      id: 'mi doc',
    });
  });

  it('/configuracion es el perfil, con accesos y etiquetas debajo; /documentos ya no existe', () => {
    expect(resolveRoute('/documentos')).toEqual({ kind: 'missing' });
    expect(resolveRoute('/configuracion')).toEqual({
      kind: 'settings',
      page: 'profile',
    });
    expect(resolveRoute('/configuracion/accesos/')).toEqual({
      kind: 'settings',
      page: 'access',
    });
    expect(resolveRoute('/configuracion/etiquetas')).toEqual({
      kind: 'settings',
      page: 'labels',
    });
    expect(settingsPath('profile')).toBe('/configuracion');
    expect(settingsPath('access')).toBe('/configuracion/accesos');
    expect(settingsPath('labels')).toBe('/configuracion/etiquetas');
  });

  it('las rutas de antes llevan a las nuevas', () => {
    expect(legacyRedirect('/accesos')).toBe('/configuracion/accesos');
    expect(legacyRedirect('/etiquetas/')).toBeUndefined();
    expect(resolveRoute('/etiquetas')).toEqual({ kind: 'labels' });
    expect(legacyRedirect('/configuracion')).toBeUndefined();
    expect(legacyRedirect('/accesos/otra')).toBeUndefined();
  });

  it('lo demás no existe', () => {
    expect(resolveRoute('/accesos')).toEqual({ kind: 'missing' });
    expect(resolveRoute('/configuracion/otra')).toEqual({ kind: 'missing' });
    expect(resolveRoute('/otra/cosa')).toEqual({ kind: 'missing' });
    expect(resolveRoute('/d/')).toEqual({ kind: 'missing' });
    expect(resolveRoute('/d/%E0%A4%A')).toEqual({ kind: 'missing' });
  });

  it('documentPath codifica el id', () => {
    expect(documentPath('mi doc')).toBe('/d/mi%20doc');
  });
});

describe('navigate', () => {
  it('cambia la ruta y con replace no suma historial', () => {
    const before = window.history.length;
    navigate('/d/uno');
    expect(pathname()).toBe('/d/uno');
    expect(window.history.length).toBe(before + 1);
    navigate('/d/dos', { replace: true });
    expect(pathname()).toBe('/d/dos');
    expect(window.history.length).toBe(before + 1);
  });
});

describe('skipsPageTransition', () => {
  it('las redirecciones y el cambio de tab no se animan; navegar y volver sí', () => {
    expect(skipsPageTransition('replace')).toBe(true);
    expect(skipsPageTransition('tab')).toBe(true);
    expect(skipsPageTransition('push')).toBe(false);
    expect(skipsPageTransition('pop')).toBe(false);
  });
});

describe('rutas de los tabs de la home', () => {
  it('/presentaciones y /tareas son tabs, con o sin barra final', () => {
    expect(resolveRoute('/presentaciones')).toEqual({ kind: 'decks' });
    expect(resolveRoute('/presentaciones/')).toEqual({ kind: 'decks' });
    expect(resolveRoute('/tareas')).toEqual({ kind: 'tasks' });
  });
});

describe('la slide en la URL', () => {
  it('withSlide la agrega y slideFromSearch la lee (desde 1)', () => {
    expect(withSlide('/p/charla', 4)).toBe('/p/charla?slide=4');
    expect(slideFromSearch('?slide=4')).toBe(4);
    expect(slideFromSearch('')).toBeUndefined();
    expect(slideFromSearch('?slide=0')).toBeUndefined();
    expect(slideFromSearch('?slide=abc')).toBeUndefined();
    expect(slideFromSearch('?slide=2.5')).toBeUndefined();
  });

  it('navegar a una ruta con ?slide no cambia la ruta que se resuelve', () => {
    expect(resolveRoute('/p/charla/editar')).toEqual({
      kind: 'deck-edit',
      id: 'charla',
    });
  });
});

describe('las tareas propias y las del equipo', () => {
  it('son la misma ruta: el parámetro vista=equipo elige el equipo', () => {
    expect(resolveRoute(TASKS_PATH)).toEqual({ kind: 'tasks' });
    expect(tasksScopeFromSearch('')).toBe('mine');
    expect(tasksScopeFromSearch('?vista=otra')).toBe('mine');
    expect(tasksScopeFromSearch('?vista=equipo')).toBe('team');
    expect(TASKS_TEAM_PATH).toBe('/tareas?vista=equipo');
  });

  it('navegar de /tareas a /tareas?vista=equipo cambia la búsqueda aunque la ruta sea la misma', () => {
    navigate(TASKS_PATH);
    expect(search()).toBe('');
    navigate(TASKS_TEAM_PATH, { tab: true });
    expect(pathname()).toBe('/tareas');
    expect(search()).toBe('?vista=equipo');
    navigate(TASKS_PATH, { tab: true });
    expect(search()).toBe('');
  });
});

describe('rutas de antes', () => {
  it('entrar a /accesos reemplaza la dirección por la nueva, sin dejar entrada en el historial', async () => {
    const before = window.history.length;
    window.history.replaceState(null, '', '/accesos?x=1');
    vi.resetModules();
    const fresh = await import('./router');
    expect(window.location.pathname).toBe('/configuracion/accesos');
    expect(window.location.search).toBe('?x=1');
    expect(fresh.pathname()).toBe('/configuracion/accesos');
    expect(window.history.length).toBe(before);

    // `/etiquetas` ya es un tab de la home: no se redirige.
    window.history.replaceState(null, '', '/etiquetas');
    vi.resetModules();
    await import('./router');
    expect(window.location.pathname).toBe('/etiquetas');
  });
});
