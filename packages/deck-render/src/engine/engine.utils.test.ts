import { describe, expect, it } from 'vitest';
import {
  clampIndex,
  countdownDisplay,
  counterText,
  indexFromScroll,
  isInWindow,
  isPrevZone,
  keyAction,
  otherMode,
  progressFraction,
  scrollLeftFor,
  windowIndexes,
} from './engine.utils';

describe('clampIndex', () => {
  it('mantiene el índice dentro de [0, total - 1]', () => {
    expect(clampIndex(-3, 5)).toBe(0);
    expect(clampIndex(2, 5)).toBe(2);
    expect(clampIndex(9, 5)).toBe(4);
  });

  it('sin slides devuelve 0, y un valor que no es número también', () => {
    expect(clampIndex(3, 0)).toBe(0);
    expect(clampIndex(Number.NaN, 5)).toBe(0);
    expect(clampIndex(Number.POSITIVE_INFINITY, 5)).toBe(0);
  });

  it('un índice con decimales se trunca', () => {
    expect(clampIndex(2.9, 5)).toBe(2);
  });
});

describe('indexFromScroll', () => {
  it('la slide visible es la más cercana al desplazamiento', () => {
    expect(indexFromScroll(0, 400, 5)).toBe(0);
    expect(indexFromScroll(199, 400, 5)).toBe(0);
    expect(indexFromScroll(201, 400, 5)).toBe(1);
    expect(indexFromScroll(1200, 400, 5)).toBe(3);
  });

  it('no pasa de la última ni baja de la primera (rebote de iOS)', () => {
    expect(indexFromScroll(99999, 400, 5)).toBe(4);
    expect(indexFromScroll(-80, 400, 5)).toBe(0);
  });

  it('con ancho 0 (carril oculto) devuelve 0', () => {
    expect(indexFromScroll(800, 0, 5)).toBe(0);
  });
});

describe('scrollLeftFor', () => {
  it('es el borde izquierdo de la slide y se limita al rango', () => {
    expect(scrollLeftFor(2, 400, 5)).toBe(800);
    expect(scrollLeftFor(9, 400, 5)).toBe(1600);
    expect(scrollLeftFor(-1, 400, 5)).toBe(0);
  });

  it('es la inversa de indexFromScroll', () => {
    for (let i = 0; i < 5; i++)
      expect(indexFromScroll(scrollLeftFor(i, 375, 5), 375, 5)).toBe(i);
  });
});

describe('keyAction', () => {
  it('las flechas, espacio y Enter avanzan; Backspace y las flechas contrarias vuelven', () => {
    for (const k of ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'])
      expect(keyAction(k), k).toBe('next');
    for (const k of ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'])
      expect(keyAction(k), k).toBe('prev');
  });

  it('Home, End, tema y pantalla completa; el resto no es del deck', () => {
    expect(keyAction('Home')).toBe('first');
    expect(keyAction('End')).toBe('last');
    expect(keyAction('t')).toBe('theme');
    expect(keyAction('T')).toBe('theme');
    expect(keyAction('f')).toBe('fullscreen');
    expect(keyAction('x')).toBeUndefined();
  });
});

describe('isPrevZone', () => {
  it('el cuarto izquierdo vuelve y el resto avanza, medido desde el borde de la raíz', () => {
    expect(isPrevZone(120, 100, 400)).toBe(true);
    expect(isPrevZone(199, 100, 400)).toBe(true);
    expect(isPrevZone(200, 100, 400)).toBe(false);
    expect(isPrevZone(480, 100, 400)).toBe(false);
  });
});

describe('contador y progreso', () => {
  it('el contador va con dos dígitos y desde 1', () => {
    expect(counterText(0, 27)).toBe('01 / 27');
    expect(counterText(26, 27)).toBe('27 / 27');
    expect(counterText(8, 120)).toBe('09 / 120');
  });

  it('la barra se llena con la slide actual', () => {
    expect(progressFraction(0, 4)).toBe(0.25);
    expect(progressFraction(3, 4)).toBe(1);
    expect(progressFraction(0, 0)).toBe(0);
  });
});

describe('otherMode', () => {
  it('alterna claro y oscuro', () => {
    expect(otherMode('light')).toBe('dark');
    expect(otherMode('dark')).toBe('light');
  });
});

describe('countdownDisplay', () => {
  const HOUR = 3600 * 1000;

  it('muestra HH:MM:SS cuando falta menos del máximo', () => {
    expect(countdownDisplay(HOUR + 61_000, 24, false)).toEqual({
      hidden: false,
      time: '01:01:01',
    });
  });

  it('se oculta al llegar la fecha o si no hay fecha válida', () => {
    expect(countdownDisplay(0, 24, false)).toEqual({ hidden: true });
    expect(countdownDisplay(-5, 24, false)).toEqual({ hidden: true });
    expect(countdownDisplay(Number.NaN, 24, false)).toEqual({ hidden: true });
  });

  it('se oculta si falta más del máximo, salvo en la vista previa', () => {
    expect(countdownDisplay(25 * HOUR, 24, false)).toEqual({ hidden: true });
    expect(countdownDisplay(25 * HOUR, 24, true)).toEqual({
      hidden: false,
      time: '25:00:00',
    });
  });
});

describe('ventana de virtualización', () => {
  it('isInWindow: a size slides de distancia o menos', () => {
    expect(isInWindow(4, 4, 1)).toBe(true);
    expect(isInWindow(3, 4, 1)).toBe(true);
    expect(isInWindow(5, 4, 1)).toBe(true);
    expect(isInWindow(6, 4, 1)).toBe(false);
    expect(isInWindow(2, 4, 1)).toBe(false);
    expect(isInWindow(0, 0, 0)).toBe(true);
  });

  it('windowIndexes: current ± size, sin salir de los bordes', () => {
    expect(windowIndexes(5, 27, 1)).toEqual([4, 5, 6]);
    expect(windowIndexes(0, 27, 1)).toEqual([0, 1]);
    expect(windowIndexes(26, 27, 1)).toEqual([25, 26]);
    expect(windowIndexes(2, 27, 2)).toEqual([0, 1, 2, 3, 4]);
    expect(windowIndexes(1, 2, 3)).toEqual([0, 1]);
  });

  it('windowIndexes: casos de borde (sin slides, índice fuera de rango, size 0)', () => {
    expect(windowIndexes(0, 0, 1)).toEqual([]);
    expect(windowIndexes(99, 5, 1)).toEqual([3, 4]);
    expect(windowIndexes(-4, 5, 1)).toEqual([0, 1]);
    expect(windowIndexes(2, 5, 0)).toEqual([2]);
    expect(windowIndexes(2, 5, -1)).toEqual([2]);
  });
});
