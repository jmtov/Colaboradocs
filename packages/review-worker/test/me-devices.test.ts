import { env } from 'cloudflare:test';
import { MAX_AVATAR_BYTES, type MyDevices } from '@colaboradocs/review-core';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  authed,
  createReviewer,
  resetDatabase,
  tokenFor,
} from './helpers';

beforeEach(resetDatabase);

describe('mis dispositivos', () => {
  it('lista los míos, marca el de ahora y dice cuántos caben; no ve los de otra persona', async () => {
    const ana = await createReviewer('Ana');
    const luis = await createReviewer('Luis');
    const token = await tokenFor(ana);
    await env.DB.prepare(
      "INSERT INTO devices (reviewer_id, device_id, first_seen_at) VALUES (?, 'otro-dispositivo-1', '2026-11-01T00:00:00Z')",
    )
      .bind(ana.id)
      .run();
    await env.DB.prepare(
      "INSERT INTO devices (reviewer_id, device_id, first_seen_at) VALUES (?, 'de-luis-dispositivo', '2026-11-01T00:00:00Z')",
    )
      .bind(luis.id)
      .run();
    const response = await authed(token, '/me/devices');
    expect(response.status).toBe(200);
    const { devices, max } = (await response.json()) as MyDevices;
    expect(devices.map((device) => device.id)).toContain('otro-dispositivo-1');
    expect(devices.map((device) => device.id)).not.toContain(
      'de-luis-dispositivo',
    );
    expect(devices.filter((device) => device.current)).toHaveLength(1);
    expect(max).toBeGreaterThan(0);
  });

  it('quitar uno suyo lo cierra; uno ajeno o inexistente es 404; sin sesión, 401', async () => {
    const ana = await createReviewer('Ana');
    const luis = await createReviewer('Luis');
    const token = await tokenFor(ana);
    await env.DB.prepare(
      "INSERT INTO devices (reviewer_id, device_id, first_seen_at) VALUES (?, 'otro-dispositivo-1', '2026-11-01T00:00:00Z')",
    )
      .bind(ana.id)
      .run();
    await env.DB.prepare(
      "INSERT INTO devices (reviewer_id, device_id, first_seen_at) VALUES (?, 'de-luis-dispositivo', '2026-11-01T00:00:00Z')",
    )
      .bind(luis.id)
      .run();
    const del = (id: string) =>
      authed(token, `/me/devices/${id}`, { method: 'DELETE' });
    expect((await del('de-luis-dispositivo')).status).toBe(404);
    expect((await del('no-existe')).status).toBe(404);
    expect((await del('otro-dispositivo-1')).status).toBe(204);
    const left = (await (
      await authed(token, '/me/devices')
    ).json()) as MyDevices;
    expect(left.devices.map((device) => device.id)).not.toContain(
      'otro-dispositivo-1',
    );
    const luisLeft = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM devices WHERE reviewer_id = ?',
    )
      .bind(luis.id)
      .first<{ n: number }>();
    expect(luisLeft?.n).toBeGreaterThan(0);
    const anon = await api('/me/devices');
    expect(anon.status).toBe(401);
  });

  it('quitar el dispositivo de ahora corta su token al instante', async () => {
    const ana = await createReviewer('Ana');
    const token = await tokenFor(ana);
    const { devices } = (await (
      await authed(token, '/me/devices')
    ).json()) as MyDevices;
    const current = devices.find((device) => device.current);
    expect(current).toBeDefined();
    expect(
      (await authed(token, `/me/devices/${current?.id}`, { method: 'DELETE' }))
        .status,
    ).toBe(204);
    expect((await authed(token, '/me/devices')).status).toBe(401);
  });
});

describe('mi imagen de perfil', () => {
  const PNG = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
  ]);
  const put = (token: string, body: BodyInit, type = 'image/png') =>
    authed(token, '/me/avatar', {
      method: 'PUT',
      body,
      headers: { 'Content-Type': type },
    });

  it('sin imagen es 404; se sube, se lee igual con su tipo y se quita', async () => {
    const ana = await createReviewer('Ana');
    const token = await tokenFor(ana);
    expect((await authed(token, '/me/avatar')).status).toBe(404);
    expect((await put(token, PNG)).status).toBe(204);
    const got = await authed(token, '/me/avatar');
    expect(got.status).toBe(200);
    expect(got.headers.get('Content-Type')).toBe('image/png');
    expect(got.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect([...new Uint8Array(await got.arrayBuffer())]).toEqual([...PNG]);
    expect(
      (await authed(token, '/me/avatar', { method: 'DELETE' })).status,
    ).toBe(204);
    expect((await authed(token, '/me/avatar')).status).toBe(404);
  });

  it('subir otra reemplaza la anterior, y cada persona tiene la suya', async () => {
    const ana = await createReviewer('Ana');
    const luis = await createReviewer('Luis');
    const anaToken = await tokenFor(ana);
    const luisToken = await tokenFor(luis);
    const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9]);
    await put(anaToken, PNG);
    await put(anaToken, JPG, 'image/jpeg');
    const got = await authed(anaToken, '/me/avatar');
    expect(got.headers.get('Content-Type')).toBe('image/jpeg');
    expect((await authed(luisToken, '/me/avatar')).status).toBe(404);
  });

  it('el tipo sale de los bytes, no del encabezado: un SVG o HTML disfrazado se rechaza', async () => {
    const token = await tokenFor(await createReviewer('Ana'));
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect((await put(token, svg, 'image/png')).status).toBe(400);
    expect((await put(token, new Uint8Array(), 'image/png')).status).toBe(400);
    expect((await authed(token, '/me/avatar')).status).toBe(404);
  });

  it('una imagen que pesa de más es 413; sin sesión, 401', async () => {
    const token = await tokenFor(await createReviewer('Ana'));
    const big = new Uint8Array(MAX_AVATAR_BYTES + 1);
    big.set(PNG);
    expect((await put(token, big)).status).toBe(413);
    expect((await api('/me/avatar')).status).toBe(401);
  });

  it('otra persona con sesión ve la imagen de cualquiera; sin imagen, 404; sin sesión, 401', async () => {
    const ana = await createReviewer('Ana');
    const luis = await createReviewer('Luis');
    const anaToken = await tokenFor(ana);
    const luisToken = await tokenFor(luis);
    await put(anaToken, PNG);
    const got = await authed(luisToken, `/people/${ana.id}/avatar`);
    expect(got.status).toBe(200);
    expect(got.headers.get('Content-Type')).toBe('image/png');
    expect([...new Uint8Array(await got.arrayBuffer())]).toEqual([...PNG]);
    expect((await authed(anaToken, `/people/${luis.id}/avatar`)).status).toBe(
      404,
    );
    expect((await api(`/people/${ana.id}/avatar`)).status).toBe(401);
  });
});
