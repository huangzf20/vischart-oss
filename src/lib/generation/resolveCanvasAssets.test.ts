import { beforeEach, describe, expect, it, vi } from 'vitest';

const searchIconifyIcons = vi.fn();
const getIconifyIconSrcFromId = vi.fn();
const generateSvgAsset = vi.fn();
const generateImageAsset = vi.fn();
const uploadUserAsset = vi.fn();

vi.mock('../iconifyIcons', () => ({
  searchIconifyIcons,
  getIconifyIconSrcFromId,
}));
vi.mock('./svgGen', () => ({ generateSvgAsset }));
vi.mock('./imageGen', () => ({ generateImageAsset }));
vi.mock('../../../api/_lib/userAssets', () => ({ uploadUserAsset }));

const { resolveCanvasAsset, CANVAS_ASSET_PLACEHOLDER_SRC } = await import('./resolveCanvasAssets');

const baseParams = {
  frame: { width: 256, height: 256 },
  jobId: 'job-1',
  projectType: 'poster' as const,
  userId: 'user-1',
};

describe('resolveCanvasAsset', () => {
  beforeEach(() => {
    searchIconifyIcons.mockReset();
    getIconifyIconSrcFromId.mockReset();
    generateSvgAsset.mockReset();
    generateImageAsset.mockReset();
    uploadUserAsset.mockReset();
  });

  it('uses Iconify when search hits', async () => {
    searchIconifyIcons.mockResolvedValue(['mdi:star']);
    getIconifyIconSrcFromId.mockReturnValue('https://api.iconify.design/mdi/star.svg');

    const result = await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'star',
        kind: 'icon',
        query: 'star',
        prompt: 'star icon',
        target: { kind: 'element', elementId: 'ico' },
      },
    });

    expect(result.src).toContain('iconify');
    expect(generateSvgAsset).not.toHaveBeenCalled();
  });

  it('walks the fallback keywords and stops at the first hit', async () => {
    searchIconifyIcons.mockImplementation(async (query: string) =>
      query === 'trending-up' ? ['mdi:trending-up'] : [],
    );
    getIconifyIconSrcFromId.mockReturnValue('https://api.iconify.design/mdi/trending-up.svg');

    const result = await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'growth',
        kind: 'icon',
        query: 'revenue growth',
        queryFallbacks: ['growth', 'trending up', 'arrow up'],
        prompt: 'growth icon',
        target: { kind: 'element', elementId: 'ico' },
      },
    });

    expect(result.src).toContain('trending-up');
    expect(searchIconifyIcons.mock.calls.map((call) => call[0])).toEqual([
      'revenue-growth',
      'growth',
      'trending-up',
    ]);
    expect(generateSvgAsset).not.toHaveBeenCalled();
  });

  it('generates only after every keyword misses', async () => {
    searchIconifyIcons.mockResolvedValue([]);
    generateSvgAsset.mockResolvedValue({
      bytes: Buffer.from('<svg/>'),
      mediaType: 'image/svg+xml',
    });
    uploadUserAsset.mockResolvedValue('asset:user-assets/u/a.svg');

    await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'growth',
        kind: 'icon',
        query: 'revenue growth',
        queryFallbacks: ['growth', 'trending up', 'arrow up', 'profit'],
        prompt: 'growth icon',
        target: { kind: 'element', elementId: 'ico' },
      },
    });

    expect(searchIconifyIcons.mock.calls.length).toBeGreaterThanOrEqual(5);
    expect(searchIconifyIcons.mock.calls.length).toBeLessThanOrEqual(10);
    expect(generateSvgAsset).toHaveBeenCalledOnce();
  });

  it('keeps searching when one Iconify call throws', async () => {
    searchIconifyIcons.mockImplementation(async (query: string) => {
      if (query === 'revenue-growth') {
        throw new Error('Iconify search failed (502)');
      }
      return query === 'growth' ? ['mdi:growth'] : [];
    });
    getIconifyIconSrcFromId.mockReturnValue('https://api.iconify.design/mdi/growth.svg');

    const result = await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'growth',
        kind: 'icon',
        query: 'revenue growth',
        queryFallbacks: ['growth'],
        prompt: 'growth icon',
        target: { kind: 'element', elementId: 'ico' },
      },
    });

    expect(result.src).toContain('growth');
    expect(generateSvgAsset).not.toHaveBeenCalled();
  });

  it('falls back to Recraft when Iconify misses', async () => {
    searchIconifyIcons.mockResolvedValue([]);
    generateSvgAsset.mockResolvedValue({
      bytes: Buffer.from('<svg/>'),
      mediaType: 'image/svg+xml',
    });
    uploadUserAsset.mockResolvedValue('asset:user-assets/u/a.svg');

    const result = await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'star',
        kind: 'icon',
        query: 'obscure-thing',
        prompt: 'obscure icon',
        target: { kind: 'element', elementId: 'ico' },
      },
    });

    expect(result.src).toBe('asset:user-assets/u/a.svg');
    expect(result.warning).toMatch(/Iconify/i);
    expect(generateSvgAsset).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'recraft/recraft-v4.1', assetType: 'icon' }),
    );
  });

  it('routes photos to gpt-image-2 and illustrations to Recraft', async () => {
    generateImageAsset.mockResolvedValue({
      base64: Buffer.from('png').toString('base64'),
      mediaType: 'image/png',
    });
    uploadUserAsset.mockResolvedValue('asset:user-assets/u/p.png');
    const photo = await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'hero',
        kind: 'photo',
        prompt: 'office photo',
        target: { kind: 'element', elementId: 'hero' },
      },
    });
    expect(generateImageAsset).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'openai/gpt-image-2' }),
    );
    expect(photo.src).toContain('user-assets');

    generateSvgAsset.mockResolvedValue({
      bytes: Buffer.from('<svg/>'),
      mediaType: 'image/svg+xml',
    });
    uploadUserAsset.mockResolvedValue('asset:user-assets/u/i.svg');
    await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'ill',
        kind: 'illustration',
        prompt: 'flat illustration',
        target: { kind: 'element', elementId: 'ill' },
      },
    });
    expect(generateSvgAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        assetType: 'illustration',
        model: 'recraft/recraft-v4.1',
      }),
    );
  });

  it('returns a visible placeholder when generation fails', async () => {
    generateImageAsset.mockResolvedValue(null);
    const result = await resolveCanvasAsset({
      ...baseParams,
      asset: {
        id: 'hero',
        kind: 'photo',
        prompt: 'office photo',
        target: { kind: 'element', elementId: 'hero' },
      },
    });
    expect(result.src).toBe(CANVAS_ASSET_PLACEHOLDER_SRC);
    expect(result.warning).toMatch(/placeholder/i);
  });
});
