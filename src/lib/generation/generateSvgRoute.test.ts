import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiRequestType } from '../../../api/_lib/credits';

const charged: AiRequestType[] = [];
const generateSvgAsset = vi.fn();
const uploadUserAsset = vi.fn();

vi.mock('nitro/h3', () => ({
  defineEventHandler: (handler: (event: unknown) => unknown) => handler,
}));

vi.mock('../../../api/_lib/credits', () => ({
  withCredits: async <T>(options: { run: () => Promise<T>; type: AiRequestType }) => {
    charged.push(options.type);
    return { balance: 95, value: await options.run() };
  },
}));

vi.mock('../../../api/_lib/userAssets', () => ({
  uploadUserAsset: (...args: unknown[]) => uploadUserAsset(...args),
}));

vi.mock('./svgGen', () => ({
  generateSvgAsset: (...args: unknown[]) => generateSvgAsset(...args),
}));

vi.mock('../../../server/lib/http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../server/lib/http')>();
  return {
    ...actual,
    authenticateRequest: async () => ({ user: { id: 'user-1' } }),
  };
});

const handler = (await import('../../../server/api/assets/generate-svg.post')).default as unknown as (
  event: { req: Request },
) => Promise<Response>;

function call(body: unknown): Promise<Response> {
  return handler({
    req: new Request('https://app.example/api/assets/generate-svg', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  });
}

const VALID_BODY = {
  prompt: 'A friendly cloud',
  model: 'recraft/recraft-v4.1-pro',
  assetType: 'icon',
  style: 'outline',
  aspectRatio: '1:1',
  brandColors: ['#635BFF'],
};

describe('POST /api/assets/generate-svg', () => {
  beforeEach(() => {
    charged.length = 0;
    generateSvgAsset.mockReset();
    uploadUserAsset.mockReset();
    generateSvgAsset.mockResolvedValue({
      bytes: Buffer.from('<svg/>'),
      mediaType: 'image/svg+xml',
    });
    uploadUserAsset.mockResolvedValue('asset:user-assets/user-1/result.svg');
  });

  it('charges SVG generation, persists the model bytes, and returns the asset', async () => {
    const response = await call(VALID_BODY);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-credits-balance')).toBe('95');
    expect(charged).toEqual(['svg_generate']);
    expect(generateSvgAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt: 'A friendly cloud',
        model: 'recraft/recraft-v4.1-pro',
        assetType: 'icon',
      }),
    );
    expect(uploadUserAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        bytes: expect.any(Buffer),
        mediaType: 'image/svg+xml',
        source: 'ai',
        userId: 'user-1',
      }),
    );
    await expect(response.json()).resolves.toMatchObject({
      id: 'result',
      src: 'asset:user-assets/user-1/result.svg',
      mediaType: 'image/svg+xml',
      prompt: 'A friendly cloud',
    });
  });

  it('rejects invalid input before reserving credits', async () => {
    const response = await call({ ...VALID_BODY, prompt: '' });

    expect(response.status).toBe(400);
    expect(charged).toEqual([]);
    expect(generateSvgAsset).not.toHaveBeenCalled();
  });
});
