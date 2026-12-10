import type {
  RichBlock,
  RichDoc,
  RichHeading,
  RichInline,
  RichList,
  RichListItem,
  RichMark,
  RichParagraph,
} from './description.types';
import {
  DESCRIPTION_HEADING_LEVELS,
  MAX_DESCRIPTION_CHARS,
  MAX_DESCRIPTION_LINK_LENGTH,
  MAX_DESCRIPTION_LIST_DEPTH,
  MAX_DESCRIPTION_NODES,
} from './task.constants';

export type DescriptionParse =
  | { ok: true; value: RichDoc | null }
  | { ok: false; error: string };

class Invalid extends Error {}

type Budget = { nodes: number; chars: number };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function spend(budget: Budget, chars = 0) {
  budget.nodes += 1;
  budget.chars += chars;
  if (budget.nodes > MAX_DESCRIPTION_NODES) {
    throw new Invalid('La descripción es demasiado compleja.');
  }
  if (budget.chars > MAX_DESCRIPTION_CHARS) {
    throw new Invalid(
      `La descripción pasa de ${MAX_DESCRIPTION_CHARS} caracteres.`,
    );
  }
}

/** Una dirección permitida: http, https o mailto, de largo razonable. `null` si no. */
function safeHref(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_DESCRIPTION_LINK_LENGTH) {
    return null;
  }
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? value : null;
  } catch {
    return null;
  }
}

function cleanMarks(value: unknown, budget: Budget): RichMark[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Invalid('Las marcas no son válidas.');
  const found = new Map<string, RichMark>();
  for (const mark of value) {
    spend(budget);
    if (!isRecord(mark)) throw new Invalid('Una marca no es válida.');
    if (mark.type === 'bold') found.set('bold', { type: 'bold' });
    else if (mark.type === 'italic') found.set('italic', { type: 'italic' });
    else if (mark.type === 'link') {
      const attrs = isRecord(mark.attrs) ? mark.attrs : {};
      const href = safeHref(attrs.href);
      if (!href) {
        throw new Invalid('Un enlace tiene que ser http, https o mailto.');
      }
      found.set('link', { type: 'link', attrs: { href } });
    } else {
      throw new Invalid('La descripción trae un formato que no se admite.');
    }
  }
  // Orden fijo: el mismo texto con las mismas marcas siempre da el mismo JSON.
  const marks = ['bold', 'italic', 'link']
    .map((type) => found.get(type))
    .filter((mark): mark is RichMark => mark !== undefined);
  return marks.length > 0 ? marks : undefined;
}

function cleanInline(value: unknown, budget: Budget): RichInline {
  if (!isRecord(value)) throw new Invalid('Un texto no es válido.');
  if (value.type === 'hardBreak') {
    spend(budget);
    return { type: 'hardBreak' };
  }
  if (value.type !== 'text' || typeof value.text !== 'string') {
    throw new Invalid('La descripción trae un formato que no se admite.');
  }
  spend(budget, value.text.length);
  const marks = cleanMarks(value.marks, budget);
  return {
    type: 'text',
    text: value.text,
    ...(marks ? { marks } : {}),
  };
}

function cleanParagraph(value: Record<string, unknown>, budget: Budget) {
  spend(budget);
  if (value.content !== undefined && !Array.isArray(value.content)) {
    throw new Invalid('Un párrafo no es válido.');
  }
  const content = (value.content ?? []).map((item: unknown) =>
    cleanInline(item, budget),
  );
  return {
    type: 'paragraph',
    ...(content.length > 0 ? { content } : {}),
  } satisfies RichParagraph;
}

function cleanHeading(
  value: Record<string, unknown>,
  budget: Budget,
): RichHeading {
  spend(budget);
  const attrs = isRecord(value.attrs) ? value.attrs : {};
  const level = DESCRIPTION_HEADING_LEVELS.find((item) => item === attrs.level);
  if (level === undefined) {
    throw new Invalid('Un encabezado es de nivel 3 o 4.');
  }
  if (value.content !== undefined && !Array.isArray(value.content)) {
    throw new Invalid('Un encabezado no es válido.');
  }
  const content = (value.content ?? []).map((item: unknown) =>
    cleanInline(item, budget),
  );
  return {
    type: 'heading',
    attrs: { level },
    ...(content.length > 0 ? { content } : {}),
  };
}

function cleanList(
  value: Record<string, unknown>,
  depth: number,
  budget: Budget,
): RichList {
  if (depth > MAX_DESCRIPTION_LIST_DEPTH) {
    throw new Invalid(
      `Las listas se anidan hasta ${MAX_DESCRIPTION_LIST_DEPTH} niveles.`,
    );
  }
  spend(budget);
  if (!Array.isArray(value.content) || value.content.length === 0) {
    throw new Invalid('Una lista no puede ir vacía.');
  }
  const items = value.content.map((item: unknown): RichListItem => {
    if (!isRecord(item) || item.type !== 'listItem') {
      throw new Invalid('Una lista solo lleva elementos de lista.');
    }
    spend(budget);
    if (!Array.isArray(item.content) || item.content.length === 0) {
      throw new Invalid('Un elemento de lista no puede ir vacío.');
    }
    const content = item.content.map((child: unknown) => {
      if (!isRecord(child)) throw new Invalid('Un elemento no es válido.');
      if (child.type === 'paragraph') return cleanParagraph(child, budget);
      if (child.type === 'bulletList' || child.type === 'orderedList') {
        return cleanList(child, depth + 1, budget);
      }
      throw new Invalid('La descripción trae un formato que no se admite.');
    });
    return { type: 'listItem', content };
  });
  return {
    type: value.type as 'bulletList' | 'orderedList',
    content: items,
  };
}

function cleanBlock(value: unknown, budget: Budget): RichBlock {
  if (!isRecord(value)) throw new Invalid('Un bloque no es válido.');
  if (value.type === 'paragraph') return cleanParagraph(value, budget);
  if (value.type === 'heading') return cleanHeading(value, budget);
  if (value.type === 'bulletList' || value.type === 'orderedList') {
    return cleanList(value, 1, budget);
  }
  throw new Invalid('La descripción trae un formato que no se admite.');
}

/** ¿El documento no tiene nada de texto (solo párrafos vacíos)? */
export function isEmptyDescription(doc: RichDoc): boolean {
  return descriptionToText(doc).trim() === '';
}

/**
 * Valida y limpia una descripción que llega de fuera. Acepta el JSON de TipTap (se comprueba contra la
 * forma fija de `RichDoc`: cualquier otro nodo o marca se rechaza, y de un enlace solo se guarda su
 * `href`), o un texto plano (párrafos separados por una línea en blanco; líneas con «- » o «1. » son
 * listas; «### » y «#### », encabezados). `null`, un texto vacío o un documento sin texto dan `null`: sin descripción.
 */
export function parseDescription(input: unknown): DescriptionParse {
  if (input === null) return { ok: true, value: null };
  try {
    if (typeof input === 'string') {
      if (input.length > MAX_DESCRIPTION_CHARS * 2) {
        throw new Invalid(
          `La descripción pasa de ${MAX_DESCRIPTION_CHARS} caracteres.`,
        );
      }
      // Pasa por la misma validación (y los mismos topes) que el JSON.
      return parseDescription(textToDescription(input));
    }
    if (
      !isRecord(input) ||
      input.type !== 'doc' ||
      !Array.isArray(input.content)
    ) {
      throw new Invalid(
        'La descripción tiene que ser un texto o un documento.',
      );
    }
    const budget: Budget = { nodes: 0, chars: 0 };
    const content = input.content.map((block: unknown) =>
      cleanBlock(block, budget),
    );
    return finish({ type: 'doc', content });
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}

/** Quita los párrafos vacíos del final y, si no queda texto, da `null`. */
function finish(doc: RichDoc): DescriptionParse {
  if (isEmptyDescription(doc)) return { ok: true, value: null };
  const content = [...doc.content];
  while (content.length > 0) {
    const last = content[content.length - 1];
    if (last?.type === 'paragraph' && !last.content) content.pop();
    else break;
  }
  // El texto plano también respeta el tope.
  const result: RichDoc = { type: 'doc', content };
  if (descriptionToText(result).length > MAX_DESCRIPTION_CHARS) {
    return {
      ok: false,
      error: `La descripción pasa de ${MAX_DESCRIPTION_CHARS} caracteres.`,
    };
  }
  return { ok: true, value: result };
}

function inlineText(content: RichInline[] | undefined): string {
  return (content ?? [])
    .map((node) => {
      if (node.type === 'hardBreak') return '\n';
      const link = node.marks?.find((mark) => mark.type === 'link');
      return link && link.type === 'link' && link.attrs.href !== node.text
        ? `${node.text} (${link.attrs.href})`
        : node.text;
    })
    .join('');
}

function listText(list: RichList, depth: number): string[] {
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  list.content.forEach((item, index) => {
    const marker = list.type === 'orderedList' ? `${index + 1}. ` : '- ';
    let first = true;
    for (const child of item.content) {
      if (child.type === 'paragraph') {
        const text = inlineText(child.content).split('\n');
        text.forEach((line, lineIndex) => {
          lines.push(
            first && lineIndex === 0
              ? `${indent}${marker}${line}`
              : `${indent}${' '.repeat(marker.length)}${line}`,
          );
        });
        first = false;
      } else {
        lines.push(...listText(child, depth + 1));
      }
    }
  });
  return lines;
}

/**
 * La descripción como texto plano: párrafos separados por una línea en blanco, listas con «- » o «1. »,
 * y los enlaces como «texto (dirección)». Sirve para buscar, para resumir en la fila y para el agente.
 */
export function descriptionToText(doc: RichDoc | null): string {
  if (!doc) return '';
  return (
    doc.content
      .map((block) => {
        if (block.type === 'paragraph') return inlineText(block.content);
        if (block.type === 'heading') {
          const title = inlineText(block.content);
          return title ? `${'#'.repeat(block.attrs.level)} ${title}` : null;
        }
        return listText(block, 0).join('\n');
      })
      // Un encabezado sin texto no cuenta.
      .filter((text): text is string => text !== null)
      .join('\n\n')
      .trim()
  );
}

const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
const ORDERED = /^\d+[.)]\s+(.*)$/;

function paragraphOf(lines: string[]): RichParagraph {
  const content: RichInline[] = [];
  lines.forEach((line, index) => {
    if (index > 0) content.push({ type: 'hardBreak' });
    if (line) content.push({ type: 'text', text: line });
  });
  return { type: 'paragraph', ...(content.length > 0 ? { content } : {}) };
}

/** Texto plano a descripción (lo que escribe el agente): lo inverso de `descriptionToText`, sin anidar listas. */
export function textToDescription(text: string): RichDoc {
  const blocks: RichBlock[] = [];
  let paragraph: string[] = [];
  let list: RichList | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) blocks.push(paragraphOf(paragraph));
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      // De «#» a «###», sección (nivel 3); de «####» en adelante, subsección (nivel 4).
      const level = (heading[1] ?? '').length <= 3 ? 3 : 4;
      const text = heading[2] ?? '';
      blocks.push({
        type: 'heading',
        attrs: { level },
        ...(text ? { content: [{ type: 'text', text }] } : {}),
      });
      continue;
    }
    const bullet = BULLET.exec(line);
    const ordered = ORDERED.exec(line);
    const match = bullet ?? ordered;
    if (match) {
      flushParagraph();
      const type = bullet ? 'bulletList' : 'orderedList';
      if (list && (list as RichList).type !== type) flushList();
      list ??= { type, content: [] };
      (list as RichList).content.push({
        type: 'listItem',
        content: [paragraphOf([match[1] ?? ''])],
      });
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return { type: 'doc', content: blocks };
}
