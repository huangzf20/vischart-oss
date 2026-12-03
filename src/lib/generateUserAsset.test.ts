import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authHeaders = vi.fn();

vi.mock('./apiAuth', () => ({
  authHeaders: (...args: unknown[]) => authHeaders(...args),
}));

describe('generateUserAsset', () => {
  beforeEach(() => {
    vi.resetModules();
    authHeaders.mockReset();
    authHeaders.mockResolvedValue(new Headers({ Authorization: 'Bearer token-1' }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts JSON prompt and returns the payload', async () => {
    const payload = {
      id: 'asset-abc',
      src: 'asset:user-assets/user-1/asset-abc.png',
      storagePath: 'user-1/asset-abc.png',
      mediaType: 'image/png',
      source: 'ai' as const,
      kind: 'other' as const,
      prompt: 'sunset over mountains',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      headers: new Headers({ 'x-credits-balance': '70' }),
      ok: true,
      json: async () => payload,
    });
    vi.stubGlobal('fetch', fetchMock);

    const { generateUserAsset } = await import('./generateUserAsset');
    const result = await generateUserAsset({
      prompt: '  sunset over mountains  ',
    });

    expect(authHeaders).toHaveBeenCalledWith({ 'Content-Type': 'application/json' });
    expect(fetchMock).toHaveBeenCalledWith('/api/assets/generate', {
      method: 'POST',
      headers: expect.any(Headers),
      body: JSON.stringify({ mode: 'generate', prompt: 'sunset over mountains' }),
    });
    expect(result).toEqual(payload);
  });

  it('posts edit payloads with action, style and reference images', async () => {
    const payload = {
      id: 'asset-edit',
      src: 'asset:user-assets/user-1/asset-edit.png',
      storagePath: 'user-1/asset-edit.png',
      mediaType: 'image/png',
      source: 'ai' as const,
      kind: 'other' as const,
      prompt: 'edited',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      headers: new Headers({ 'x-credits-balance': '60' }),
      ok: true,
      json: async () => payload,
    });
    vi.stubGlobal('fetch', fetchMock);

    const { generateUserAsset } = await import('./generateUserAsset');
    await generateUserAsset({
      mode: 'edit',
      action: 'restyle',
      prompt: '',
      style: 'anime',
      aspectRatio: '3:4',
      referenceImages: [{ url: 'https://example.com/cat.png' }],
    });

    expect(fetchMock).toHaveBeenCalledWith('/api/assets/generate', {
      method: 'POST',
      headers: expect.any(Headers),
      body: JSON.stringify({
        mode: 'edit',
        prompt: '',
        action: 'restyle',
        aspectRatio: '3:4',
        style: 'anime',
        referenceImages: [{ url: 'https://example.com/cat.png' }],
      }),
    });
  });

  it('allows an empty prompt in edit mode', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      headers: new Headers(),
      ok: true,
      json: async () => ({ id: 'a', src: 'asset:x/y.png' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { generateUserAsset } = await import('./generateUserAsset');
    await expect(
      generateUserAsset({ mode: 'edit', action: 'enhance', prompt: '' }),
    ).resolves.toMatchObject({ id: 'a' });
  });

  it('throws using the server message on non-OK response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      headers: new Headers(),
      ok: false,
      json: async () => ({ code: 'IMAGE_FAILED', message: 'Image generation failed.' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { generateUserAsset } = await import('./generateUserAsset');

    await expect(generateUserAsset({ prompt: 'test image' })).rejects.toThrow(
      'Image generation failed.',
    );
  });
});
