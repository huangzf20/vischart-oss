import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authHeaders = vi.fn();

vi.mock('./apiAuth', () => ({
  authHeaders: (...args: unknown[]) => authHeaders(...args),
}));

describe('generateSvgUserAsset', () => {
  beforeEach(() => {
    vi.resetModules();
    authHeaders.mockReset();
    authHeaders.mockResolvedValue(new Headers({ Authorization: 'Bearer token-1' }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the structured SVG request and returns the asset', async () => {
    const payload = {
      id: 'svg-1',
      src: 'asset:user-assets/user-1/svg-1.svg',
      storagePath: 'user-1/svg-1.svg',
      mediaType: 'image/svg+xml',
      source: 'ai' as const,
      kind: 'other' as const,
      prompt: 'Cloud',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      headers: new Headers({ 'x-credits-balance': '95' }),
      ok: true,
      json: async () => payload,
    });
    vi.stubGlobal('fetch', fetchMock);

    const { generateSvgUserAsset } = await import('./generateSvgUserAsset');
    await expect(
      generateSvgUserAsset({
        prompt: '  Cloud  ',
        model: 'quiverai/arrow-1.1',
        assetType: 'icon',
        style: 'outline',
        aspectRatio: '1:1',
        brandColors: ['#635BFF'],
      }),
    ).resolves.toEqual(payload);

    expect(fetchMock).toHaveBeenCalledWith('/api/assets/generate-svg', {
      method: 'POST',
      headers: expect.any(Headers),
      body: JSON.stringify({
        prompt: 'Cloud',
        model: 'quiverai/arrow-1.1',
        assetType: 'icon',
        style: 'outline',
        aspectRatio: '1:1',
        brandColors: ['#635BFF'],
      }),
    });
  });

  it('throws the server message on failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        headers: new Headers(),
        ok: false,
        json: async () => ({ message: 'SVG was invalid.' }),
      }),
    );

    const { generateSvgUserAsset } = await import('./generateSvgUserAsset');
    await expect(
      generateSvgUserAsset({
        prompt: 'Cloud',
        model: 'recraft/recraft-v4.1-pro',
        assetType: 'icon',
        style: 'auto',
        aspectRatio: '1:1',
      }),
    ).rejects.toThrow('SVG was invalid.');
  });
});
