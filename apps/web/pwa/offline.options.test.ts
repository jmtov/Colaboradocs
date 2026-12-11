import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { generateServiceWorker } from '@enrique/offline-kit/build';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OFFLINE_OPTIONS } from './offline.options';

const writeFile = (root: string, file: string, content: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), content);
};

const makeBuild = (root: string) => {
  writeFile(root, 'index.html', '<html>inicio</html>');
  writeFile(root, 'assets/app-ab12.js', 'console.log("app");');
  writeFile(root, 'assets/app-cd34.css', 'body{color:#000}');
  writeFile(root, 'documentos/fuente.pdf', 'pdf de la fuente');
  writeFile(root, 'documentos/sub/otra.pdf', 'pdf anidado');
  writeFile(root, 'icons/icon-192.png', 'png');
};

const readSw = (root: string) => readFileSync(join(root, 'sw.js'), 'utf8');

const readField = (sw: string, key: string): unknown => {
  const match = sw.match(new RegExp(`"${key}":(\\[[^\\]]*\\]|"[^"]*")`));
  if (!match) throw new Error(`sw.js no trae el campo "${key}"`);
  return JSON.parse(match[1]);
};

describe('offline.options con el service worker real', () => {
  let root: string;
  let precache: string[];
  let config: Record<string, unknown>;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'sw-'));
    makeBuild(root);
    generateServiceWorker({ ...OFFLINE_OPTIONS, root });
    const sw = readSw(root);
    precache = readField(sw, 'precache') as string[];
    config = {
      precache,
      bypass: readField(sw, 'bypass'),
      hashed: readField(sw, 'hashed'),
      navigation: readField(sw, 'navigation'),
      prefix: readField(sw, 'prefix'),
      version: readField(sw, 'version'),
    };
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('precachea los archivos de la página y la raíz', () => {
    expect(precache).toEqual(
      expect.arrayContaining([
        '/assets/app-ab12.js',
        '/assets/app-cd34.css',
        '/icons/icon-192.png',
        '/',
      ]),
    );
  });

  it('no precachea nada de /documentos/', () => {
    expect(precache.length).toBeGreaterThan(0);
    expect(precache.filter((url) => url.startsWith('/documentos/'))).toEqual(
      [],
    );
  });

  it('deja pasar /api/ a la red', () => {
    expect(config.bypass).toEqual(['/api/']);
  });

  it('los archivos con huella se sirven desde cualquier versión', () => {
    expect(config.hashed).toEqual(['/assets/']);
  });

  it('es una SPA: toda ruta abre la raíz', () => {
    expect(config.navigation).toBe('spa');
    expect(config.prefix).toBe('colaboradocs');
  });

  it('la versión cambia si cambia un archivo precacheado', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sw-'));
    try {
      makeBuild(dir);
      const first = generateServiceWorker({ ...OFFLINE_OPTIONS, root: dir });
      writeFile(dir, 'assets/app-ab12.js', 'console.log("otra versión");');
      const second = generateServiceWorker({ ...OFFLINE_OPTIONS, root: dir });
      expect(second.version).not.toBe(first.version);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
