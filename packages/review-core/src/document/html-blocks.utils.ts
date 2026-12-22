import { assignBlockIds, normalizeBlockText } from '../review/blocks.utils';
import type { DocumentContent } from './document.types';

/**
 * Los bloques revisables de un documento sin DOM, para el Worker. Tiene que dar lo mismo que
 * `buildProse` de la web (lo comprueba `htmlBlocks.test.ts` allá). Lee el HTML ya saneado.
 */

type HtmlNode = { tag: string; children: (HtmlNode | string)[] };

const TOKEN =
  /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+|</g;
const VOID_TAGS = new Set(['br', 'img']);
const NOTE_PREFIX = 'Para qué sirve';
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const name = String(entity);
    if (!name.startsWith('#')) return NAMED_ENTITIES[name] ?? match;
    const hex = name[1] === 'x' || name[1] === 'X';
    const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

function parse(html: string): HtmlNode {
  const root: HtmlNode = { tag: 'body', children: [] };
  const open: HtmlNode[] = [root];
  const current = () => open[open.length - 1] ?? root;
  for (const [token, slash, name] of html.matchAll(TOKEN)) {
    if (name === undefined) {
      current().children.push(decodeEntities(token));
      continue;
    }
    const tag = name.toLowerCase();
    if (slash) {
      const at = open.map((node) => node.tag).lastIndexOf(tag);
      if (at > 0) open.length = at;
      continue;
    }
    const node: HtmlNode = { tag, children: [] };
    current().children.push(node);
    if (!VOID_TAGS.has(tag)) open.push(node);
  }
  return root;
}

function textOf(node: HtmlNode | string): string {
  return typeof node === 'string' ? node : node.children.map(textOf).join('');
}

function elementsOf(node: HtmlNode): HtmlNode[] {
  return node.children.filter((child) => typeof child !== 'string');
}

/** El primer párrafo «Para qué sirve» es una nota: no se comenta. */
function isNote(node: HtmlNode): boolean {
  const first = elementsOf(node)[0];
  if (!first || first.tag !== 'strong') return false;
  return textOf(first).startsWith(NOTE_PREFIX);
}

function isBlock(node: HtmlNode): boolean {
  if (node.tag === 'p') return !isNote(node);
  return ['li', 'pre', 'dd', 'tr'].includes(node.tag);
}

function blockText(node: HtmlNode): string {
  if (node.tag !== 'tr') return textOf(node);
  return elementsOf(node)
    .map((cell) => textOf(cell).trim())
    .join(' · ');
}

/** En orden de lectura. Dentro de una celda no hay bloques: el bloque es la fila. */
function collect(node: HtmlNode, found: string[]) {
  if (isBlock(node)) found.push(blockText(node));
  if (node.tag === 'td' || node.tag === 'th' || node.tag === 'pre') return;
  for (const child of elementsOf(node)) collect(child, found);
}

/** Id → texto normalizado de cada bloque revisable del documento. */
export function documentBlocks(
  content: Pick<DocumentContent, 'sections'>,
): Map<string, string> {
  const blocks = new Map<string, string>();
  for (const section of content.sections) {
    const texts: string[] = [];
    collect(parse(section.html), texts);
    const ids = assignBlockIds(
      texts.map((text) => ({ sectionId: section.id, text })),
    );
    ids.forEach((id, index) => {
      if (id) blocks.set(id, normalizeBlockText(texts[index] ?? ''));
    });
  }
  return blocks;
}
