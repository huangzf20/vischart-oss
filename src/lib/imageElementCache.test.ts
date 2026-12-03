import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeImage {
  static instances: FakeImage[] = [];

  crossOrigin: string | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = '';

  constructor() {
    FakeImage.instances.push(this);
  }
}

function lastImage(): FakeImage {
  const image = FakeImage.instances.at(-1);
  if (!image) {
    throw new Error('no Image was constructed');
  }
  return image;
}

describe('loadCachedImageElement', () => {
  beforeEach(() => {
    vi.resetModules();
    FakeImage.instances = [];
    vi.stubGlobal('Image', FakeImage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('decodes a src once and reuses the cached element', async () => {
    const { loadCachedImageElement } = await import('./imageElementCache');

    const pending = loadCachedImageElement('https://example.com/a.png');
    lastImage().onload?.();
    const first = await pending;

    const second = await loadCachedImageElement('https://example.com/a.png');

    expect(FakeImage.instances).toHaveLength(1);
    expect(second).toBe(first);
  });

  it('shares one decode between concurrent callers', async () => {
    const { loadCachedImageElement } = await import('./imageElementCache');

    const first = loadCachedImageElement('https://example.com/a.png');
    const second = loadCachedImageElement('https://example.com/a.png');
    lastImage().onload?.();

    const [firstImage, secondImage] = await Promise.all([first, second]);

    expect(FakeImage.instances).toHaveLength(1);
    expect(secondImage).toBe(firstImage);
  });

  it('returns null for a failed decode and retries on the next call', async () => {
    const { loadCachedImageElement } = await import('./imageElementCache');

    const pending = loadCachedImageElement('https://example.com/broken.png');
    lastImage().onerror?.();

    expect(await pending).toBeNull();

    const retried = loadCachedImageElement('https://example.com/broken.png');
    lastImage().onload?.();

    expect(await retried).not.toBeNull();
    expect(FakeImage.instances).toHaveLength(2);
  });

  it('sets crossOrigin so signed URLs stay canvas-taint free', async () => {
    const { loadCachedImageElement } = await import('./imageElementCache');

    const pending = loadCachedImageElement('https://example.com/a.png');
    const image = lastImage();
    image.onload?.();
    await pending;

    expect(image.crossOrigin).toBe('anonymous');
  });

  it.each([
    ['blob:https://example.com/9f0c-icon', 'icon object URLs are revoked after drawing'],
    ['data:image/png;base64,AAAA', 'data URLs would cache a huge key'],
  ])('bypasses the cache for transient src %s', async (src) => {
    const { loadCachedImageElement } = await import('./imageElementCache');

    const first = loadCachedImageElement(src);
    lastImage().onload?.();
    await first;

    const second = loadCachedImageElement(src);
    lastImage().onload?.();
    await second;

    expect(FakeImage.instances).toHaveLength(2);
  });

  it('evicts the least recently used entry past the cache limit', async () => {
    const { IMAGE_ELEMENT_CACHE_LIMIT, loadCachedImageElement } = await import(
      './imageElementCache'
    );

    const load = async (src: string) => {
      const pending = loadCachedImageElement(src);
      lastImage().onload?.();
      return pending;
    };

    for (let index = 0; index < IMAGE_ELEMENT_CACHE_LIMIT; index += 1) {
      await load(`https://example.com/${index}.png`);
    }
    // Touch the oldest entry so it is no longer the eviction candidate.
    await loadCachedImageElement('https://example.com/0.png');
    await load('https://example.com/overflow.png');

    const decodeCount = FakeImage.instances.length;
    await loadCachedImageElement('https://example.com/0.png');
    expect(FakeImage.instances).toHaveLength(decodeCount);

    await load('https://example.com/1.png');
    expect(FakeImage.instances).toHaveLength(decodeCount + 1);
  });
});
