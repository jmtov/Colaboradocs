import { MAX_IMAGE_BYTES } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import { authed, createReviewer, resetDatabase, tokenFor } from './helpers';

beforeEach(resetDatabase);

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
]);
const upload = (token: string, body: BodyInit) =>
  authed(token, '/admin/images', {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'image/png' },
  });

describe('imágenes de los documentos', () => {
  it('quien sube es quien edita borradores o crea documentos; la ve cualquiera con sesión, con su tipo real', async () => {
    const admin = await tokenFor(
      await createReviewer('Ana', { isAdmin: true }),
    );
    const reader = await tokenFor(await createReviewer('Luis'));
    const response = await upload(admin, PNG);
    expect(response.status).toBe(201);
    const { id, src } = (await response.json()) as { id: string; src: string };
    expect(src).toBe(`/api/images/${id}`);
    const got = await authed(reader, `/images/${id}`);
    expect(got.status).toBe(200);
    expect(got.headers.get('Content-Type')).toBe('image/png');
    expect(got.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect([...new Uint8Array(await got.arrayBuffer())]).toEqual([...PNG]);
  });

  it('sin sesión no se sube ni se ve', async () => {
    expect((await upload('', PNG)).status).toBe(401);
    const admin = await tokenFor(
      await createReviewer('Ana', { isAdmin: true }),
    );
    const { id } = (await (await upload(admin, PNG)).json()) as { id: string };
    const anonymous = await authed('', `/images/${id}`);
    expect(anonymous.status).toBe(401);
  });

  it('rechaza lo que no es imagen (aunque lo diga el encabezado), lo vacío y lo grande', async () => {
    const admin = await tokenFor(
      await createReviewer('Ana', { isAdmin: true }),
    );
    expect((await upload(admin, '<svg onload="x()"></svg>')).status).toBe(400);
    expect((await upload(admin, new Uint8Array())).status).toBe(400);
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect((await upload(admin, big)).status).toBe(413);
  });

  it('un id que no existe o mal formado es 404', async () => {
    const reader = await tokenFor(await createReviewer('Luis'));
    expect((await authed(reader, '/images/no-existe-12345')).status).toBe(404);
    expect((await authed(reader, '/images/x')).status).toBe(404);
  });
});
