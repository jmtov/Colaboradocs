import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createD1ImageStorage,
  createMemoryImageStorage,
  type ImageStorage,
} from '@/document/image.storage';
import { createReviewer, resetDatabase } from './helpers';

beforeEach(resetDatabase);

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

/** Lo que cualquier almacenamiento de imágenes tiene que cumplir. */
function contract(name: string, make: () => Promise<ImageStorage>) {
  describe(`almacenamiento de imágenes: ${name}`, () => {
    it('guarda y devuelve los mismos bytes con su tipo; lo que no existe es null', async () => {
      const storage = await make();
      const owner = await createReviewer('Ana');
      await storage.save({
        id: 'abc12345-def',
        contentType: 'image/png',
        data: PNG.buffer.slice(0),
        uploadedBy: owner.id,
        now: '2026-12-10T00:00:00Z',
      });
      const found = await storage.find('abc12345-def');
      expect(found?.contentType).toBe('image/png');
      expect([...(found?.data ?? [])]).toEqual([...PNG]);
      expect(await storage.find('no-existe-123')).toBeNull();
    });
  });
}

contract('D1', async () => createD1ImageStorage(env.DB));
contract('memoria', async () => createMemoryImageStorage());
