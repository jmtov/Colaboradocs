import { marked } from 'marked';
import {
  buildDocument,
  type ConvertOptions,
  type RawSection,
} from './convert.utils';

/** Quita el frontmatter YAML del inicio; devuelve el resto y su `title:` si lo trae. */
function stripFrontmatter(markdown: string): { body: string; title?: string } {
  const found = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(
    markdown,
  );
  if (!found) return { body: markdown };
  const title = /^title:\s*(.+?)\s*$/m.exec(found[1] ?? '')?.[1];
  return {
    body: markdown.slice(found[0].length),
    title: title?.replace(/^(["'])(.*)\1$/, '$2'),
  };
}

/** El HTML de marked en una sola línea, salvo dentro de `<pre>`, donde los saltos de línea son contenido. */
function compact(html: string): string {
  return html
    .split(/(<pre[\s\S]*?<\/pre>)/)
    .map((part, index) =>
      index % 2 === 1
        ? part.replace(/\n(?=<\/code>)/, '')
        : part.replace(/\n/g, ''),
    )
    .join('')
    .trim();
}

const INTRO_TITLE = 'Introducción';

/**
 * Convierte Markdown al formato del documento:
 *   `# Título` (opcional) · `## Sección` · `### Grupo` · párrafos, listas,
 *   **negrita**, *cursiva*. Cada `## ` abre una sección nueva.
 * Lo que va antes del primer `## ` (salvo el `# ` del título y el frontmatter) queda como
 * una sección inicial «Introducción». El frontmatter se ignora, salvo su `title:`.
 * Los bloques de código (```) y las citas (`>`) se conservan.
 */
export function markdownToDocument(markdown: string, options: ConvertOptions) {
  const sections: RawSection[] = [];
  const front = stripFrontmatter(markdown);
  let title: string | undefined = front.title;
  let titleFromH1 = false;
  let seenH2 = false;
  let hadIntro = false;
  // Lo de antes del primer `## ` va a una sección inicial; si no hay nada, no se crea.
  let current: { title: string; lines: string[]; intro?: boolean } | null = {
    title: INTRO_TITLE,
    lines: [],
    intro: true,
  };
  const flush = () => {
    if (!current) return;
    const html = compact(
      marked.parse(current.lines.join('\n'), { async: false }) as string,
    );
    if (!current.intro || html) sections.push({ title: current.title, html });
    if (current.intro && html) hadIntro = true;
  };

  let inFence = false;
  for (const line of front.body.split('\n')) {
    if (/^```/.test(line)) inFence = !inFence;
    const h1 = !inFence && /^# (.+)/.exec(line);
    const h2 = !inFence && /^## (.+)/.exec(line);
    if (h1) {
      // El `# ` manda sobre el `title:` del frontmatter.
      if (!titleFromH1) title = h1[1]?.trim();
      titleFromH1 = true;
    } else if (h2) {
      flush();
      seenH2 = true;
      current = { title: h2[1]?.trim() ?? '', lines: [] };
    } else {
      current?.lines.push(line);
    }
  }
  flush();

  const warnings: string[] = [];
  if (hadIntro && seenH2) {
    warnings.push(
      'Había texto antes del primer «## »: quedó como la sección «Introducción».',
    );
  }
  if (!seenH2) {
    warnings.push(
      'No encontré ninguna sección: usa «## Título» para cada una.',
    );
  }
  return buildDocument(title, sections, options, warnings);
}
