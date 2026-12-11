import {
  assignBlockIds,
  isDocumentImageSrc,
  isSafeLinkUrl,
} from '@colaboradocs/review-core';
import { findLinks } from './linkify.utils';
import styles from './Prose.module.css';
import { findPeople } from './people.utils';
import { wrapScrollable } from './scrollShadow';

export type ProseOptions = {
  sectionId: string;
  /**
   * Contenido principal de la página: bloques revisables, enlaces a glosario y
   * citas, e ids para el índice. Apagado, es solo lectura (hojas inferiores).
   */
  reviewable: boolean;
  /** Términos del glosario a enlazar: cómo se escribe -> entrada. */
  glossaryTerms?: Record<string, string>;
  /** Personas a enlazar: cómo se escribe -> nombre registrado. */
  peopleTerms?: Record<string, string>;
  /** La dirección `blob:` de una imagen adjunta (pide sesión). Sin esto la imagen no se carga. */
  loadImage?: (src: string) => Promise<string>;
};

type Context = {
  options: ProseOptions;
  blocks: { element: HTMLElement; text: string }[];
};

const NOTE_PREFIX = 'Para qué sirve';

function isNote(element: Element): boolean {
  const first = element.firstElementChild;
  if (!first || first.tagName !== 'STRONG') return false;
  return (first.textContent ?? '').startsWith(NOTE_PREFIX);
}

/** 2 para un título de grupo (h3), 3 para el de un eje o bloque (h4), 0 si no entra al índice. */
function outlineLevel(source: Element): 0 | 2 | 3 {
  if (source.tagName === 'H3') return 2;
  return source.tagName === 'H4' ? 3 : 0;
}

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  return element;
}

function convertChildren(source: Node, target: Node, context: Context) {
  for (const child of Array.from(source.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      target.appendChild(document.createTextNode(child.nodeValue ?? ''));
    } else if (child instanceof Element) {
      target.appendChild(convertElement(child, context));
    }
  }
}

function convertInto<T extends Element>(
  target: T,
  source: Element,
  context: Context,
): T {
  convertChildren(source, target, context);
  return target;
}

/** El texto de una fila lleva sus celdas separadas, para el id y para mostrarlo en el hilo. */
function blockText(source: Element): string {
  if (source.tagName !== 'TR') return source.textContent ?? '';
  return Array.from(source.children)
    .map((cell) => (cell.textContent ?? '').trim())
    .join(' · ');
}

function registerBlock(
  element: HTMLElement,
  source: Element,
  context: Context,
) {
  if (!context.options.reviewable) return;
  // Dentro de una tabla el bloque es la fila, no lo que lleva cada celda.
  if (source.closest('td, th')) return;
  context.blocks.push({ element, text: blockText(source) });
}

function convertElement(source: Element, context: Context): Node {
  const { reviewable } = context.options;

  switch (source.tagName) {
    case 'P': {
      const note = isNote(source);
      const className = note
        ? `${styles.paragraph} ${styles.note}`
        : styles.paragraph;
      const element = create('p', className);
      if (!note) registerBlock(element, source, context);
      convertChildren(source, element, context);
      return element;
    }
    case 'H3': {
      const element = create('h3', styles.heading);
      convertChildren(source, element, context);
      return element;
    }
    case 'H4': {
      const element = create('h4', styles.subheading);
      convertChildren(source, element, context);
      return element;
    }
    case 'H5': {
      const element = create('h5', styles.label);
      convertChildren(source, element, context);
      return element;
    }
    case 'UL':
    case 'OL': {
      const ordered = source.tagName === 'OL';
      const element = create(
        ordered ? 'ol' : 'ul',
        ordered ? styles.numbers : styles.bullets,
      );
      convertChildren(source, element, context);
      return element;
    }
    case 'LI': {
      const element = create('li', styles.item);
      registerBlock(element, source, context);
      convertChildren(source, element, context);
      return element;
    }
    case 'PRE': {
      // El texto tal cual (con sus saltos de línea); nunca HTML.
      const element = create('pre', styles.code);
      element.textContent = source.textContent ?? '';
      registerBlock(element, source, context);
      return wrapScrollable(element);
    }
    case 'BLOCKQUOTE': {
      const element = create('blockquote', styles.quote);
      convertChildren(source, element, context);
      return element;
    }
    case 'DL': {
      const element = create('dl', styles.definitions);
      convertChildren(source, element, context);
      return element;
    }
    case 'DT': {
      const element = create('dt', styles.defTerm);
      element.dataset.glossaryTerm = (source.textContent ?? '').trim();
      convertChildren(source, element, context);
      return element;
    }
    case 'DD': {
      const element = create('dd', styles.definition);
      registerBlock(element, source, context);
      convertChildren(source, element, context);
      return element;
    }
    case 'STRONG': {
      const element = create('strong', styles.strong);
      convertChildren(source, element, context);
      return element;
    }
    case 'A': {
      const href = source.getAttribute('href') ?? '';
      if (!isSafeLinkUrl(href)) {
        const fragment = document.createDocumentFragment();
        convertChildren(source, fragment, context);
        return fragment;
      }
      const element = create('a', styles.link);
      element.href = href;
      // Los de afuera se abren en otra pestaña para no perder el documento ni los comentarios.
      if (/^https?:/i.test(href)) {
        element.target = '_blank';
        element.rel = 'noopener noreferrer';
      }
      convertChildren(source, element, context);
      return element;
    }
    case 'EM': {
      const text = source.textContent ?? '';
      const isCite = text.startsWith('[');
      const element = create('em', isCite ? styles.cite : styles.emphasis);
      if (isCite && reviewable) {
        element.dataset.cite = text;
        element.dataset.interactive = '';
      }
      convertChildren(source, element, context);
      return element;
    }
    case 'BR':
      return create('br');
    case 'IMG': {
      const src = source.getAttribute('src') ?? '';
      if (!isDocumentImageSrc(src)) return document.createDocumentFragment();
      const element = create('img', styles.image);
      element.alt = source.getAttribute('alt') ?? '';
      element.loading = 'lazy';
      context.options.loadImage?.(src).then(
        (url) => {
          element.src = url;
        },
        () => {
          element.dataset.broken = '';
        },
      );
      return element;
    }
    case 'TABLE': {
      // Se envuelve para que una tabla ancha se deslice sola en pantallas angostas.
      const wrapper = create('div', styles.tableWrap);
      const element = create('table', styles.table);
      convertChildren(source, element, context);
      wrapper.appendChild(element);
      return wrapScrollable(wrapper);
    }
    case 'THEAD':
      return convertInto(create('thead'), source, context);
    case 'TBODY':
      return convertInto(create('tbody'), source, context);
    case 'TR': {
      const element = create('tr');
      registerBlock(element, source, context);
      return convertInto(element, source, context);
    }
    case 'TH':
      return convertInto(create('th', styles.cell), source, context);
    case 'TD':
      return convertInto(create('td', styles.cell), source, context);
    default: {
      const fragment = document.createDocumentFragment();
      convertChildren(source, fragment, context);
      return fragment;
    }
  }
}

/** Envuelve en un botón de tarjeta cada nombre de persona del texto. */
function linkPeople(root: HTMLElement, people: Record<string, string>) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

  for (const node of textNodes) {
    const parent = node.parentElement;
    if (!parent || parent.closest('h3, h4, h5, em, a')) continue;
    const text = node.nodeValue ?? '';
    const found = findPeople(text, people);
    if (found.length === 0) continue;

    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const person of found) {
      fragment.appendChild(
        document.createTextNode(text.slice(cursor, person.start)),
      );
      const span = create('span', styles.personLink);
      span.textContent = text.slice(person.start, person.end);
      span.dataset.interactive = '';
      span.dataset.person = person.name;
      fragment.appendChild(span);
      cursor = person.end;
    }
    fragment.appendChild(document.createTextNode(text.slice(cursor)));
    node.replaceWith(fragment);
  }
}

/** Enlaza términos del glosario y "sección N" dentro del texto corrido. */
function linkify(
  root: HTMLElement,
  sectionId: string,
  terms: Record<string, string>,
) {
  const seen = new Set<string>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

  for (const node of textNodes) {
    const parent = node.parentElement;
    if (!parent || parent.closest('h3, em, a, [data-person]')) continue;
    const text = node.nodeValue ?? '';
    const links = findLinks(
      text,
      seen,
      { linkTerms: sectionId !== 'glosario' },
      terms,
    );
    if (links.length === 0) continue;

    const fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const link of links) {
      fragment.appendChild(
        document.createTextNode(text.slice(cursor, link.start)),
      );
      const span = create('span');
      span.textContent = text.slice(link.start, link.end);
      span.dataset.interactive = '';
      if (link.kind === 'term') {
        span.className = styles.glossaryLink ?? '';
        span.dataset.term = link.label;
      } else {
        span.className = styles.sectionRef ?? '';
        span.dataset.section = link.sectionNumber;
      }
      fragment.appendChild(span);
      cursor = link.end;
    }
    fragment.appendChild(document.createTextNode(text.slice(cursor)));
    node.replaceWith(fragment);
  }
}

/** Convierte el HTML limitado de una sección en DOM con clases, ids de bloque y enlaces. */
export function buildProse(html: string, options: ProseOptions): HTMLElement {
  const parsed = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html',
  );
  const root = create('div', styles.prose);
  const context: Context = { options, blocks: [] };

  Array.from(parsed.body.children).forEach((source, index) => {
    const converted = convertElement(source, context);
    if (options.reviewable && converted instanceof HTMLElement) {
      const level = outlineLevel(source);
      if (level > 0) {
        converted.id = `${options.sectionId}--${index}`;
        converted.dataset.outlineLevel = String(level);
      }
    }
    root.appendChild(converted);
  });

  if (options.reviewable) {
    const ids = assignBlockIds(
      context.blocks.map((block) => ({
        sectionId: options.sectionId,
        text: block.text,
      })),
    );
    context.blocks.forEach((block, index) => {
      const id = ids[index];
      if (id) block.element.dataset.blockId = id;
    });
    linkPeople(root, options.peopleTerms ?? {});
    linkify(root, options.sectionId, options.glossaryTerms ?? {});
  }
  return root;
}
