import { describe, expect, it } from 'vitest';
import { movedOrder, priorityRoom } from './task.order.utils';

const ORDER = ['a', 'b', 'c', 'd', 'e'];

describe('movedOrder', () => {
  it('lleva al principio, sube, baja y lleva al final', () => {
    expect(movedOrder(ORDER, ORDER, 'c', 'top')).toEqual([
      'c',
      'a',
      'b',
      'd',
      'e',
    ]);
    expect(movedOrder(ORDER, ORDER, 'c', 'up')).toEqual([
      'a',
      'c',
      'b',
      'd',
      'e',
    ]);
    expect(movedOrder(ORDER, ORDER, 'c', 'down')).toEqual([
      'a',
      'b',
      'd',
      'c',
      'e',
    ]);
    expect(movedOrder(ORDER, ORDER, 'c', 'bottom')).toEqual([
      'a',
      'b',
      'd',
      'e',
      'c',
    ]);
  });

  it('en el extremo no hay nada que mover', () => {
    expect(movedOrder(ORDER, ORDER, 'a', 'top')).toBeNull();
    expect(movedOrder(ORDER, ORDER, 'a', 'up')).toBeNull();
    expect(movedOrder(ORDER, ORDER, 'e', 'down')).toBeNull();
    expect(movedOrder(ORDER, ORDER, 'e', 'bottom')).toBeNull();
  });

  it('dentro de una columna solo se corren sus tareas; las de fuera no se mueven de su lugar', () => {
    // «b», «d» y «e» son la columna: b → d → e. Subir «d» la pone antes de «b», sin tocar «a» ni «c».
    expect(movedOrder(ORDER, ['b', 'd', 'e'], 'd', 'up')).toEqual([
      'a',
      'd',
      'c',
      'b',
      'e',
    ]);
    expect(movedOrder(ORDER, ['b', 'd', 'e'], 'e', 'top')).toEqual([
      'a',
      'e',
      'c',
      'b',
      'd',
    ]);
  });

  it('una tarea que no está en la lista no se mueve', () => {
    expect(movedOrder(ORDER, ORDER, 'z', 'top')).toBeNull();
  });
});

describe('priorityRoom', () => {
  it('dice si queda lugar arriba y abajo dentro del grupo', () => {
    expect(priorityRoom(ORDER, ORDER, 'a')).toEqual({ up: false, down: true });
    expect(priorityRoom(ORDER, ORDER, 'c')).toEqual({ up: true, down: true });
    expect(priorityRoom(ORDER, ORDER, 'e')).toEqual({ up: true, down: false });
    expect(priorityRoom(ORDER, ['c'], 'c')).toEqual({ up: false, down: false });
  });
});
