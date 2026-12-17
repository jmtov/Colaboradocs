import { hashText } from './blocks.utils';

/**
 * A qué bloque nuevo pasa el hilo de un párrafo que se editó. Ante la duda no se mueve: un
 * comentario en el párrafo equivocado es peor que uno huérfano.
 */

/** Parecido mínimo (palabras en común, de 0 a 1) para mover un hilo. */
const MIN_SIMILARITY = 0.6;
/** Ventaja mínima sobre el segundo candidato. */
const MIN_MARGIN = 0.15;

function words(text: string): string[] {
  return (
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** Coeficiente de Sørensen–Dice sobre palabras, contando repeticiones. */
function similarity(a: string, b: string): number {
  const first = words(a);
  const second = words(b);
  if (first.length + second.length === 0) return 0;
  const left = new Map<string, number>();
  for (const word of first) left.set(word, (left.get(word) ?? 0) + 1);
  let shared = 0;
  for (const word of second) {
    const count = left.get(word) ?? 0;
    if (count === 0) continue;
    left.set(word, count - 1);
    shared += 1;
  }
  return (2 * shared) / (first.length + second.length);
}

/** El id de sección: el de bloque sin el hash del texto ni el número de aparición. */
function sectionOf(blockId: string, text: string): string {
  return blockId.slice(0, blockId.lastIndexOf(`-${hashText(text)}`));
}

/**
 * `before` y `after` son id → texto de la versión vigente y de la nueva; `blockIds`, los bloques
 * que tienen comentarios. Devuelve id viejo → id nuevo, solo para los que se mueven: a un bloque
 * que antes no existía, de la misma sección.
 */
export function remapBlocks(
  before: Map<string, string>,
  after: Map<string, string>,
  blockIds: Iterable<string>,
): Map<string, string> {
  const added = [...after].filter(([id]) => !before.has(id));
  const moves = new Map<string, string>();
  for (const blockId of blockIds) {
    const text = before.get(blockId);
    if (text === undefined || after.has(blockId)) continue;
    const section = sectionOf(blockId, text);
    const ranked = added
      .filter(([id, next]) => sectionOf(id, next) === section)
      .map(([id, next]) => ({ id, score: similarity(text, next) }))
      .sort((a, b) => b.score - a.score);
    const [best, second] = ranked;
    if (!best || best.score < MIN_SIMILARITY) continue;
    if (second && best.score - second.score < MIN_MARGIN) continue;
    moves.set(blockId, best.id);
  }
  return moves;
}
