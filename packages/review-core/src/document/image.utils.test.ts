import { describe, expect, it } from 'vitest';
import {
  detectImageType,
  documentImageSrcs,
  imageIdFromSrc,
  isDocumentImageSrc,
  isSafeSvg,
  MAX_IMAGE_BYTES,
  MAX_SVG_BYTES,
  maxBytesFor,
} from './image.utils';

describe('isDocumentImageSrc', () => {
  it('solo acepta la dirección de un adjunto', () => {
    expect(isDocumentImageSrc('/api/images/0a1b2c3d-4e5f')).toBe(true);
    expect(isDocumentImageSrc('/api/images/x')).toBe(false);
    expect(isDocumentImageSrc('https://a.co/api/images/0a1b2c3d4e')).toBe(
      false,
    );
    expect(isDocumentImageSrc('/api/images/0a1b2c3d4e/../x')).toBe(false);
  });
  it('saca el id', () => {
    expect(imageIdFromSrc('/api/images/0a1b2c3d4e')).toBe('0a1b2c3d4e');
    expect(imageIdFromSrc('/otra')).toBeNull();
  });
});

describe('detectImageType', () => {
  it('reconoce JPEG, PNG y WebP por sus bytes y rechaza el resto', () => {
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'image/jpeg',
    );
    expect(
      detectImageType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe('image/png');
    expect(
      detectImageType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')),
    ).toBe('image/webp');
    expect(
      detectImageType(new TextEncoder().encode('<html><svg></svg></html>')),
    ).toBeNull();
  });
});

const svg = (inner: string, attrs = '') =>
  new TextEncoder().encode(
    `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"${attrs}>${inner}</svg>`,
  );

describe('SVG adjunto', () => {
  it('acepta un dibujo con estilos y referencias internas', () => {
    expect(
      isSafeSvg(
        svg(
          '<defs><linearGradient id="g"/></defs><style>.a{fill:#333}</style><rect class="a" fill="url(#g)" width="5" height="5"/><text>Hola</text><use href="#g"/>',
        ),
      ),
    ).toBe(true);
    expect(detectImageType(svg('<rect/>'))).toBe('image/svg+xml');
  });

  it('rechaza código, referencias externas y entidades', () => {
    const bad = [
      '<script>alert(1)</script>',
      '<rect onclick="x()"/>',
      '<foreignObject><div/></foreignObject>',
      '<image href="https://a.co/x.png"/>',
      '<image href="data:image/png;base64,AAAA"/>',
      '<a href="javascript:alert(1)"><rect/></a>',
      '<use xlink:href="https://a.co/x.svg#a"/>',
      '<rect style="fill:url(https://a.co/x)"/>',
      '<style>@import url(https://a.co/x.css);</style>',
      '<set attributeName="href" to="javascript:alert(1)"/>',
      '<iframe src="x"/>',
    ];
    for (const inner of bad) expect(isSafeSvg(svg(inner)), inner).toBe(false);
    expect(
      isSafeSvg(
        new TextEncoder().encode(
          '<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg"></svg>',
        ),
      ),
    ).toBe(false);
  });

  it('rechaza lo que no es un SVG completo o pasa del tope', () => {
    expect(
      isSafeSvg(new TextEncoder().encode('<html><svg></svg></html>')),
    ).toBe(false);
    expect(isSafeSvg(new TextEncoder().encode('<svg>'))).toBe(false);
    expect(isSafeSvg(new Uint8Array(0))).toBe(false);
    expect(isSafeSvg(new Uint8Array([0xff, 0xfe, 0x3c]))).toBe(false);
    expect(isSafeSvg(svg('x'.repeat(MAX_SVG_BYTES)))).toBe(false);
  });

  it('el tope de un SVG es menor que el de una imagen', () => {
    expect(maxBytesFor('image/svg+xml')).toBe(MAX_SVG_BYTES);
    expect(maxBytesFor('image/png')).toBe(MAX_IMAGE_BYTES);
  });
});

describe('documentImageSrcs', () => {
  const A = '/api/images/0a1b2c3d-4e5f';
  const B = '/api/images/ffeeddcc9988';

  it('las saca de donde estén, sin repetir y en orden', () => {
    const content = {
      sections: [
        { html: `<img src="${A}" alt="a"><p>x</p><img src="${B}" alt="b">` },
        { html: `<img src="${A}" alt="otra vez">` },
      ],
    };
    expect(documentImageSrcs(content)).toEqual([A, B]);
  });

  it('no toma direcciones externas ni ids demasiado cortos', () => {
    expect(
      documentImageSrcs({
        html: '<img src="https://a.co/x.png"><img src="/api/images/x">',
      }),
    ).toEqual([]);
  });

  it('no corta un id más largo de lo permitido', () => {
    const long = `/api/images/${'a'.repeat(70)}`;
    expect(documentImageSrcs({ html: long })).toEqual([]);
  });

  it('sin imágenes devuelve una lista vacía', () => {
    expect(documentImageSrcs({ title: 'Hola' })).toEqual([]);
  });
});
