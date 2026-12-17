import { describe, expect, it } from 'vitest';
import { assignBlockIds } from './blocks.utils';
import { remapBlocks } from './remap.utils';

function blocks(...entries: [string, string][]): Map<string, string> {
  const ids = assignBlockIds(
    entries.map(([sectionId, text]) => ({ sectionId, text })),
  );
  return new Map(ids.map((id, i) => [id ?? '', entries[i]?.[1] ?? '']));
}

function idOf(map: Map<string, string>, text: string): string {
  for (const [id, value] of map) if (value === text) return id;
  throw new Error(`no hay bloque «${text}»`);
}

const OLD = 'La reunión queda para el lunes en la tarde';
const NEW = 'La reunión queda para el martes en la tarde';
const OTHER = 'El presupuesto lo revisa la junta directiva';

function moved(before: Map<string, string>, after: Map<string, string>) {
  return remapBlocks(before, after, [idOf(before, OLD)]).get(idOf(before, OLD));
}

describe('remapBlocks', () => {
  it('mueve el hilo al párrafo retocado, aunque la sección lleve guiones', () => {
    const before = blocks(['anexo-1', OLD]);
    const after = blocks(['anexo-1', OTHER], ['anexo-1', NEW]);
    expect(moved(before, after)).toBe(idOf(after, NEW));
  });

  it('no mueve a un texto que no se le parece', () => {
    expect(moved(blocks(['a', OLD]), blocks(['a', OTHER]))).toBeUndefined();
  });

  it('no mueve si dos candidatos se parecen igual', () => {
    const after = blocks(
      ['a', NEW],
      ['a', 'La reunión queda para el jueves en la tarde'],
    );
    expect(moved(blocks(['a', OLD]), after)).toBeUndefined();
  });

  it('no cambia de sección', () => {
    expect(moved(blocks(['a', OLD]), blocks(['b', NEW]))).toBeUndefined();
  });

  it('no mueve a un párrafo que ya existía antes', () => {
    const before = blocks(['a', OLD], ['a', NEW]);
    expect(moved(before, blocks(['a', NEW]))).toBeUndefined();
  });

  it('un bloque intacto o que ya estaba huérfano no se toca', () => {
    const before = blocks(['a', OLD]);
    expect(remapBlocks(before, before, [...before.keys(), 'a-zzz']).size).toBe(
      0,
    );
  });
});
