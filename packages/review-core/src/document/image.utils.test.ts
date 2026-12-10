import { describe, expect, it } from 'vitest';
import {
  detectImageType,
  imageIdFromSrc,
  isDocumentImageSrc,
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
    expect(detectImageType(new TextEncoder().encode('<svg></svg>'))).toBeNull();
  });
});
