import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_IMAGE_INSERT_SIZE,
  loadImageNaturalSize,
  resolveImageInsertSize,
  resolveImageInsertSizeAsync,
  scaleImageInsertSize,
} from './imageInsertSize';

const createPublicUserAssetUrlMap = vi.fn();

vi.mock('./userAssets', () => ({
  createPublicUserAssetUrlMap: (...args: unknown[]) =>
    createPublicUserAssetUrlMap(...args),
}));

describe('scaleImageInsertSize', () => {
  it('preserves landscape aspect ratio within max dimension', () => {
    expect(scaleImageInsertSize({ width: 1200, height: 800 })).toEqual({
      width: 360,
      height: 240,
    });
  });

  it('preserves portrait aspect ratio within max dimension', () => {
    expect(scaleImageInsertSize({ width: 800, height: 1200 })).toEqual({
      width: 240,
      height: 360,
    });
  });

  it('does not upscale images smaller than max dimension', () => {
    expect(scaleImageInsertSize({ width: 200, height: 100 })).toEqual({
      width: 200,
      height: 100,
    });
  });
});

describe('fitImageFrameToNaturalSize', () => {
  it('keeps the current max edge while adopting the new natural aspect (expand)', async () => {
    const { fitImageFrameToNaturalSize } = await import('./imageInsertSize');
    // Square frame → 16:9 natural: longer edge stays 300, height shrinks.
    expect(
      fitImageFrameToNaturalSize(
        { width: 300, height: 300 },
        { width: 1600, height: 900 },
      ),
    ).toEqual({ width: 300, height: 169 });
  });

  it('keeps size when aspect ratio is unchanged', async () => {
    const { fitImageFrameToNaturalSize } = await import('./imageInsertSize');
    expect(
      fitImageFrameToNaturalSize(
        { width: 300, height: 200 },
        { width: 1500, height: 1000 },
      ),
    ).toEqual({ width: 300, height: 200 });
  });
});

describe('resolveImageInsertSize', () => {
  it('scales when both width and height are provided', () => {
    expect(resolveImageInsertSize({ width: 1920, height: 1080 })).toEqual({
      width: 360,
      height: 203,
    });
  });

  it('returns null when dimensions are missing so callers can probe the image', () => {
    expect(resolveImageInsertSize({ src: 'https://example.com/photo.jpg' })).toBeNull();
  });
});

describe('loadImageNaturalSize', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves natural width and height from a loaded image', async () => {
    class FakeImage {
      naturalWidth = 0;
      naturalHeight = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        this.naturalWidth = 1600;
        this.naturalHeight = 900;
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.stubGlobal('Image', FakeImage);

    await expect(loadImageNaturalSize('https://cdn.example/a.jpg')).resolves.toEqual({
      width: 1600,
      height: 900,
    });
  });
});

describe('resolveImageInsertSizeAsync', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    createPublicUserAssetUrlMap.mockReset();
  });

  it('probes natural size when payload omits width/height (my/upload/ai)', async () => {
    class FakeImage {
      naturalWidth = 0;
      naturalHeight = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        this.naturalWidth = 1200;
        this.naturalHeight = 600;
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.stubGlobal('Image', FakeImage);

    await expect(
      resolveImageInsertSizeAsync({ src: 'https://cdn.example/wide.jpg' }),
    ).resolves.toEqual({ width: 360, height: 180 });
  });

  it('resolves asset: refs to public URLs before probing so my/upload/ai keep aspect ratio', async () => {
    createPublicUserAssetUrlMap.mockReturnValue({
      'user-assets/u1/photo.png': 'https://public.example/photo.png',
    });

    class FakeImage {
      naturalWidth = 0;
      naturalHeight = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        expect(value).toBe('https://public.example/photo.png');
        this.naturalWidth = 1600;
        this.naturalHeight = 900;
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.stubGlobal('Image', FakeImage);

    await expect(
      resolveImageInsertSizeAsync({ src: 'asset:user-assets/u1/photo.png' }),
    ).resolves.toEqual({ width: 360, height: 203 });
  });

  it('prefers probeSrc when provided (already-resolved display URL)', async () => {
    class FakeImage {
      naturalWidth = 0;
      naturalHeight = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        expect(value).toBe('https://public.example/from-grid.jpg');
        this.naturalWidth = 800;
        this.naturalHeight = 400;
        queueMicrotask(() => this.onload?.());
      }
    }

    vi.stubGlobal('Image', FakeImage);

    await expect(
      resolveImageInsertSizeAsync({
        src: 'asset:user-assets/u1/grid.png',
        probeSrc: 'https://public.example/from-grid.jpg',
      }),
    ).resolves.toEqual({ width: 360, height: 180 });
    expect(createPublicUserAssetUrlMap).not.toHaveBeenCalled();
  });

  it('falls back when the image fails to load', async () => {
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }

    vi.stubGlobal('Image', FakeImage);

    await expect(
      resolveImageInsertSizeAsync({ src: 'https://cdn.example/broken.jpg' }),
    ).resolves.toEqual({ ...DEFAULT_IMAGE_INSERT_SIZE });
  });
});

describe('DEFAULT_IMAGE_INSERT_SIZE', () => {
  it('keeps a non-square fallback only for failed probes', () => {
    expect(DEFAULT_IMAGE_INSERT_SIZE.width).not.toEqual(DEFAULT_IMAGE_INSERT_SIZE.height);
  });
});
