import { MAX_IMAGE_BYTES, MAX_SVG_BYTES } from '@colaboradocs/review-core';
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

  it('acepta un SVG autónomo, lo sirve aislado y rechaza uno con código o muy pesado', async () => {
    const admin = await tokenFor(
      await createReviewer('Ana', { isAdmin: true }),
    );
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5" fill="#333"/></svg>';
    const response = await upload(admin, svg);
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    const got = await authed(admin, `/images/${id}`);
    expect(got.headers.get('Content-Type')).toBe('image/svg+xml');
    expect(got.headers.get('Content-Security-Policy')).toContain('sandbox');
    expect(await got.text()).toBe(svg);
    expect(
      (await upload(admin, svg.replace('<rect', '<script>x()</script><rect')))
        .status,
    ).toBe(400);
    const big = svg.replace(
      '<rect',
      `<!-- ${'x'.repeat(MAX_SVG_BYTES)} --><rect`,
    );
    expect((await upload(admin, big)).status).toBe(400);
  });

  it('por JSON (para el agente): un SVG como texto o una imagen en base64; exactamente uno', async () => {
    const agent = await tokenFor(
      await createReviewer('Claude', { isAgent: true }),
    );
    const post = (body: unknown) =>
      authed(agent, '/admin/images/upload', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5" fill="#333"/></svg>';
    const asText = await post({ text: svg });
    expect(asText.status).toBe(201);
    const { id } = (await asText.json()) as { id: string };
    expect(await (await authed(agent, `/images/${id}`)).text()).toBe(svg);

    const asBase64 = await post({ base64: btoa(String.fromCharCode(...PNG)) });
    expect(asBase64.status).toBe(201);

    expect((await post({})).status).toBe(400);
    expect((await post({ text: svg, base64: 'AAAA' })).status).toBe(400);
    expect((await post({ text: '<svg onload="x()"></svg>' })).status).toBe(400);
    expect((await post({ base64: '%%%no es base64' })).status).toBe(400);
    expect((await post({ base64: btoa('no es una imagen') })).status).toBe(400);
    expect((await post({ base64: 'A'.repeat(1_400_000) })).status).toBe(413);
  });
});
