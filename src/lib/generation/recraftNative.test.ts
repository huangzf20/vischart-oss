import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { recraftPathForAction, runRecraftUtility } from './recraftNative';

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
const SVG_BASE64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

describe('recraftPathForAction', () => {
  it('maps each utility action to its native endpoint', () => {
    expect(recraftPathForAction('remove_bg')).toBe('/images/removeBackground');
    expect(recraftPathForAction('vectorize')).toBe('/images/vectorize');
    expect(recraftPathForAction('upscale')).toBe('/images/crispUpscale');
  });
});

describe('runRecraftUtility', () => {
  it('posts the image url with bearer auth and b64_json response format', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ image: { b64_json: PNG_BASE64 } }));

    const result = await runRecraftUtility({
      action: 'remove_bg',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      imageUrl: 'https://cdn.example/a.png',
      token: 'secret-token',
    });

    expect(result).toEqual({ base64: PNG_BASE64, mediaType: 'image/png' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://external.api.recraft.ai/v1/images/removeBackground');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({
      image_url: 'https://cdn.example/a.png',
      response_format: 'b64_json',
    });
  });

  it('accepts a data url in the url field and sniffs SVG bytes', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ image: { url: `data:image/svg+xml;base64,${SVG_BASE64}` } }),
    );

    const result = await runRecraftUtility({
      action: 'vectorize',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      imageUrl: 'https://cdn.example/a.png',
      token: 'secret-token',
    });

    expect(result).toEqual({ base64: SVG_BASE64, mediaType: 'image/svg+xml' });
  });

  it('accepts a raw base64 payload in the url field', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ image: { url: SVG_BASE64 } }));

    const result = await runRecraftUtility({
      action: 'vectorize',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      imageUrl: 'https://cdn.example/a.png',
      token: 'secret-token',
    });

    expect(result).toEqual({ base64: SVG_BASE64, mediaType: 'image/svg+xml' });
  });

  it('downloads an http result url and keeps the sniffed media type', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ image: { url: 'https://cdn.recraft.example/r.png' } }))
      .mockResolvedValueOnce(
        new Response(Buffer.from(PNG_BASE64, 'base64'), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
      );

    const result = await runRecraftUtility({
      action: 'upscale',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      imageUrl: 'https://cdn.example/a.png',
      token: 'secret-token',
    });

    expect(result).toEqual({ base64: PNG_BASE64, mediaType: 'image/png' });
    expect(fetchImpl.mock.calls[1]?.[0]).toBe('https://cdn.recraft.example/r.png');
  });

  it('rejects when the token is missing', async () => {
    const fetchImpl = vi.fn();

    await expect(
      runRecraftUtility({
        action: 'remove_bg',
        fetchImpl: fetchImpl as unknown as typeof fetch,
        imageUrl: 'https://cdn.example/a.png',
        token: '  ',
      }),
    ).rejects.toThrow(/RECRAFT_API_TOKEN/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('turns Recraft size errors into a clear user-facing message', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: 'image size should be no more than 15728640' }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        }),
    );

    await expect(
      runRecraftUtility({
        action: 'upscale',
        fetchImpl: fetchImpl as unknown as typeof fetch,
        imageUrl: 'https://cdn.example/a.png',
        token: 'secret-token',
      }),
    ).rejects.toThrow('Image is too large. Try a smaller image (max 15MB).');
  });

  it('rejects an empty provider payload', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ image: {} }));

    await expect(
      runRecraftUtility({
        action: 'vectorize',
        fetchImpl: fetchImpl as unknown as typeof fetch,
        imageUrl: 'https://cdn.example/a.png',
        token: 'secret-token',
      }),
    ).rejects.toThrow(/no image/i);
  });

  it('refuses non-http result urls', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ image: { url: 'file:///etc/passwd' } }));

    await expect(
      runRecraftUtility({
        action: 'remove_bg',
        fetchImpl: fetchImpl as unknown as typeof fetch,
        imageUrl: 'https://cdn.example/a.png',
        token: 'secret-token',
      }),
    ).rejects.toThrow(/unsupported/i);
  });
});

describe('prepareRecraftImageInput', () => {
  it('compresses oversized raster images below Recraft’s 15MB limit', async () => {
    const { prepareRecraftImageInput } = await import('./recraftNative');
    const oversizedPng = await sharp({
      create: {
        width: 4096,
        height: 4096,
        channels: 4,
        background: { r: 30, g: 80, b: 160, alpha: 0.7 },
      },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
    expect(oversizedPng.byteLength).toBeGreaterThan(15 * 1024 * 1024);

    const imageUrl = await prepareRecraftImageInput(oversizedPng, 'image/png');
    const bytes = Buffer.from(imageUrl.slice(imageUrl.indexOf(',') + 1), 'base64');

    expect(imageUrl).toMatch(/^data:image\/webp;base64,/);
    expect(bytes.byteLength).toBeLessThanOrEqual(15 * 1024 * 1024);
  });

  it('returns a clear error when an oversized image cannot be compressed', async () => {
    const { prepareRecraftImageInput } = await import('./recraftNative');

    await expect(
      prepareRecraftImageInput(
        Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${' '.repeat(15 * 1024 * 1024)}</svg>`),
        'image/svg+xml',
      ),
    ).rejects.toThrow('Image is too large. Try a smaller image (max 15MB).');
  });
});
