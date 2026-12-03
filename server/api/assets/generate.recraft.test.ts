import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiRequestType } from '../../../api/_lib/credits';

/**
 * Route-level coverage for the Recraft utility edits: they must bypass AI Gateway,
 * charge the cheap image_utility type, and persist whatever media Recraft returns.
 * Author: Mike
 */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
const SVG_BASE64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');

const charged: AiRequestType[] = [];

vi.mock('nitro/h3', () => ({
  defineEventHandler: (handler: (event: unknown) => unknown) => handler,
}));

vi.mock('../../../api/_lib/credits', () => ({
  isInsufficientCreditsError: () => false,
  withCredits: async <T>(options: { run: () => Promise<T>; type: AiRequestType }) => {
    charged.push(options.type);
    return { balance: 95, value: await options.run() };
  },
}));

vi.mock('../../../api/_lib/userAssets', () => ({
  downloadUserAssetUrl: vi.fn(async () => null),
  uploadUserAsset: vi.fn(async (input: { mediaType: string }) =>
    input.mediaType === 'image/svg+xml'
      ? 'asset:user-assets/user-1/result.svg'
      : 'asset:user-assets/user-1/result.png',
  ),
}));

vi.mock('../../../src/lib/generation/recraftNative', () => ({
  prepareRecraftImageInput: vi.fn(
    async (bytes: Buffer, mediaType: string) =>
      `data:${mediaType};base64,${bytes.toString('base64')}`,
  ),
  runRecraftUtility: vi.fn(async () => ({ base64: PNG_BASE64, mediaType: 'image/png' })),
}));

vi.mock('../../../src/lib/generation/imageGen', () => ({
  generateImageAsset: vi.fn(async () => ({ base64: PNG_BASE64, mediaType: 'image/png' })),
}));

vi.mock('../../lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/http')>();
  return {
    ...actual,
    authenticateRequest: async () => ({ user: { id: 'user-1' } }),
  };
});

const handler = (await import('./generate.post')).default as unknown as (event: {
  req: Request;
}) => Promise<Response>;
const { downloadUserAssetUrl, uploadUserAsset } = await import('../../../api/_lib/userAssets');
const { prepareRecraftImageInput, runRecraftUtility } =
  await import('../../../src/lib/generation/recraftNative');
const { generateImageAsset } = await import('../../../src/lib/generation/imageGen');

function call(body: unknown): Promise<Response> {
  return handler({
    req: new Request('https://app.example/api/assets/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  });
}

function editBody(action: string, reference: Record<string, string>) {
  return {
    mode: 'edit',
    action,
    prompt: '',
    aspectRatio: '1:1',
    referenceImages: [reference],
  };
}

const PNG_DATA_URL = `data:image/png;base64,${PNG_BASE64}`;
const SVG_DATA_URL = `data:image/svg+xml;base64,${SVG_BASE64}`;

beforeEach(() => {
  charged.length = 0;
  vi.mocked(runRecraftUtility).mockClear();
  vi.mocked(uploadUserAsset).mockClear();
  vi.mocked(downloadUserAssetUrl).mockClear();
  vi.mocked(downloadUserAssetUrl).mockResolvedValue(null);
  vi.mocked(prepareRecraftImageInput).mockClear();
  vi.mocked(generateImageAsset).mockClear();
  vi.mocked(runRecraftUtility).mockResolvedValue({ base64: PNG_BASE64, mediaType: 'image/png' });
});

describe('Recraft utility edits', () => {
  it.each(['remove_bg', 'vectorize', 'upscale'])(
    'routes %s to Recraft instead of AI Gateway',
    async (action) => {
      const response = await call(editBody(action, { dataUrl: PNG_DATA_URL }));

      expect(response.status).toBe(200);
      expect(vi.mocked(runRecraftUtility).mock.calls[0]?.[0]).toMatchObject({
        action,
        imageUrl: PNG_DATA_URL,
      });
      expect(generateImageAsset).not.toHaveBeenCalled();
      expect(charged).toEqual(['image_utility']);
    },
  );

  it('persists the returned bytes and reports the credits balance', async () => {
    vi.mocked(runRecraftUtility).mockResolvedValue({
      base64: SVG_BASE64,
      mediaType: 'image/svg+xml',
    });

    const response = await call(editBody('vectorize', { dataUrl: PNG_DATA_URL }));

    expect(response.headers.get('x-credits-balance')).toBe('95');
    expect(vi.mocked(uploadUserAsset).mock.calls[0]?.[0]).toMatchObject({
      mediaType: 'image/svg+xml',
      source: 'ai',
      userId: 'user-1',
    });
    await expect(response.json()).resolves.toMatchObject({
      id: 'result',
      mediaType: 'image/svg+xml',
      src: 'asset:user-assets/user-1/result.svg',
    });
  });

  it('requires a source image', async () => {
    const response = await call({ mode: 'edit', action: 'upscale', referenceImages: [] });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ code: 'NO_INPUT' });
    expect(runRecraftUtility).not.toHaveBeenCalled();
  });

  it('rejects SVG sources for vectorize and upscale but allows them for remove_bg', async () => {
    for (const action of ['vectorize', 'upscale']) {
      const rejected = await call(editBody(action, { dataUrl: SVG_DATA_URL }));
      expect(rejected.status).toBe(400);
      await expect(rejected.json()).resolves.toMatchObject({ code: 'UNSUPPORTED_SOURCE' });
    }
    expect(runRecraftUtility).not.toHaveBeenCalled();

    const accepted = await call(editBody('remove_bg', { dataUrl: SVG_DATA_URL }));
    expect(accepted.status).toBe(200);
    expect(runRecraftUtility).toHaveBeenCalledTimes(1);
  });

  it('keeps charging image_edit for Gateway edits', async () => {
    const response = await call(editBody('enhance', { dataUrl: PNG_DATA_URL }));

    expect(response.status).toBe(200);
    expect(charged).toEqual(['image_edit']);
    expect(generateImageAsset).toHaveBeenCalledTimes(1);
    expect(runRecraftUtility).not.toHaveBeenCalled();
  });

  it('downloads this project’s user-assets URL instead of outbound-fetching it', async () => {
    const bytes = Buffer.from(PNG_BASE64, 'base64');
    vi.mocked(downloadUserAssetUrl).mockResolvedValue({ bytes, contentType: 'image/png' });
    const url =
      'http://127.0.0.1:54321/storage/v1/object/public/user-assets/another-user/source.png';

    const response = await call(editBody('enhance', { url }));

    expect(response.status).toBe(200);
    expect(downloadUserAssetUrl).toHaveBeenCalledWith(url);
    expect(vi.mocked(generateImageAsset).mock.calls[0]?.[0].prompt).toEqual({
      text: expect.any(String),
      images: [bytes],
    });
  });

  it('prepares downloaded user assets before sending them to Recraft', async () => {
    const bytes = Buffer.from(PNG_BASE64, 'base64');
    vi.mocked(downloadUserAssetUrl).mockResolvedValue({ bytes, contentType: 'image/png' });
    const url =
      'http://127.0.0.1:54321/storage/v1/object/public/user-assets/another-user/source.png';

    const response = await call(editBody('upscale', { url }));

    expect(response.status).toBe(200);
    expect(prepareRecraftImageInput).toHaveBeenCalledWith(bytes, 'image/png');
    expect(vi.mocked(runRecraftUtility).mock.calls[0]?.[0].imageUrl).toBe(PNG_DATA_URL);
  });

  it('returns a clear input error without charging when Recraft preparation fails', async () => {
    vi.mocked(prepareRecraftImageInput).mockRejectedValueOnce(
      Object.assign(new Error('Image is too large. Try a smaller image (max 15MB).'), {
        name: 'RecraftInputError',
      }),
    );

    const response = await call(editBody('upscale', { dataUrl: PNG_DATA_URL }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'INVALID_REFERENCE',
      message: 'Image is too large. Try a smaller image (max 15MB).',
    });
    expect(charged).toEqual([]);
  });

  it('returns the clear provider size error from the utility call', async () => {
    vi.mocked(runRecraftUtility).mockRejectedValueOnce(
      Object.assign(new Error('Image is too large. Try a smaller image (max 15MB).'), {
        name: 'RecraftInputError',
      }),
    );

    const response = await call(editBody('upscale', { dataUrl: PNG_DATA_URL }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: 'INVALID_REFERENCE',
      message: 'Image is too large. Try a smaller image (max 15MB).',
    });
    expect(charged).toEqual(['image_utility']);
  });
});
