import { describe, expect, it } from 'vitest';
import {
  listSupportedImageSizes,
  modelSupportsExplicitImageSize,
  nearestSupportedImageSize,
  resolveArtboardImageSize,
  resolveImageSize,
} from './artboard';

describe('resolveImageSize', () => {
  it('uses 2048 base for Recraft Pro 1:1', () => {
    expect(resolveImageSize('1:1', 'recraft/recraft-v4.1-pro', 'poster')).toBe('2048x2048');
  });

  it('uses 1024 base for non-Pro Recraft 1:1', () => {
    expect(resolveImageSize('1:1', 'recraft/recraft-v4', 'poster')).toBe('1024x1024');
  });

  it('uses Pro 4:5 size for recraft-v4.1-pro', () => {
    expect(resolveImageSize('4:5', 'recraft/recraft-v4.1-pro', 'poster')).toBe('1792x2304');
  });

  it('uses official Recraft Pro 2:1 size', () => {
    expect(resolveImageSize('2:1', 'recraft/recraft-v4.1-pro', 'poster')).toBe('3072x1536');
  });

  it('uses standard Recraft sizes for the 1K gateway model', () => {
    expect(resolveImageSize('1:1', 'recraft/recraft-v4.1', 'poster', '1k')).toBe('1024x1024');
    expect(resolveImageSize('16:9', 'recraft/recraft-v4.1', 'poster', '1k')).toBe('1344x768');
    expect(resolveImageSize('2:1', 'recraft/recraft-v4.1', 'poster', '1k')).toBe('1536x768');
  });

  it('defaults seedream-5.0-pro to 2K 1:1', () => {
    expect(resolveImageSize('1:1', 'bytedance/seedream-5.0-pro', 'poster')).toBe('2048x2048');
  });

  it('maps poster 4:5 to seedream 2K', () => {
    expect(resolveImageSize('4:5', 'bytedance/seedream-5.0-pro', 'poster')).toBe('1792x2240');
  });

  it('maps deck 16:9 to seedream 2K', () => {
    expect(resolveImageSize('16:9', 'bytedance/seedream-5.0-pro', 'presentation')).toBe(
      '2560x1440',
    );
  });

  it('clamps seedream aspect ratio narrower than 1/16 up to 1:16', () => {
    const size = resolveImageSize('1:32', 'bytedance/seedream-5.0-pro', 'poster');
    const [width, height] = size.split('x').map(Number);
    expect(width / height).toBeCloseTo(1 / 16, 5);
    expect(width * height).toBeLessThanOrEqual(2048 * 2048);
    expect(width * height).toBeGreaterThanOrEqual(1024 * 1024);
    expect(width % 16).toBe(0);
    expect(height % 16).toBe(0);
  });

  it('clamps seedream aspect ratio wider than 16 down to 16:1', () => {
    const size = resolveImageSize('32:1', 'bytedance/seedream-5.0-pro', 'poster');
    const [width, height] = size.split('x').map(Number);
    expect(width / height).toBeCloseTo(16, 5);
    expect(width * height).toBeLessThanOrEqual(2048 * 2048);
    expect(width % 16).toBe(0);
    expect(height % 16).toBe(0);
  });

  it('defaults gpt-image-2 to the 1K tier when quality is omitted', () => {
    expect(resolveImageSize('1:1', 'openai/gpt-image-2', 'poster')).toBe('1024x1024');
    expect(resolveImageSize('16:9', 'openai/gpt-image-2', 'poster')).toBe('1088x608');
  });

  it('maps gpt-image-2 quality tiers to resolution for 1:1', () => {
    expect(resolveImageSize('1:1', 'openai/gpt-image-2', 'poster', '1k')).toBe('1024x1024');
    expect(resolveImageSize('1:1', 'openai/gpt-image-2', 'poster', '2k')).toBe('2048x2048');
    expect(resolveImageSize('1:1', 'openai/gpt-image-2', 'poster', '4k')).toBe('2880x2880');
  });

  it('maps gpt-image-2 16:9 quality tiers by long-edge targets', () => {
    expect(resolveImageSize('16:9', 'openai/gpt-image-2', 'poster', '1k')).toBe('1088x608');
    expect(resolveImageSize('16:9', 'openai/gpt-image-2', 'poster', '2k')).toBe('2048x1152');
    expect(resolveImageSize('16:9', 'openai/gpt-image-2', 'poster', '4k')).toBe('3840x2160');
  });

  it('keeps gpt-image-2 sizes within official constraints', () => {
    for (const quality of ['1k', '2k', '4k'] as const) {
      for (const ratio of ['1:1', '4:5', '21:9', '9:16'] as const) {
        const size = resolveImageSize(ratio, 'openai/gpt-image-2', 'poster', quality);
        const [width, height] = size.split('x').map(Number);
        expect(width % 16).toBe(0);
        expect(height % 16).toBe(0);
        expect(Math.max(width, height)).toBeLessThanOrEqual(3840);
        expect(width * height).toBeGreaterThanOrEqual(655_360);
        expect(width * height).toBeLessThanOrEqual(8_294_400);
        expect(Math.max(width, height) / Math.min(width, height)).toBeLessThanOrEqual(3);
      }
    }
  });

  it('keeps legacy dall-e discrete sizes and ignores quality', () => {
    expect(resolveImageSize('1:1', 'openai/dall-e-3', 'poster', '4k')).toBe('1024x1024');
    expect(resolveImageSize('16:9', 'openai/dall-e-3', 'poster', '2k')).toBe('1536x1024');
  });

  it('uses the 1K tier for seedream when quality is 1k', () => {
    const size = resolveImageSize('1:1', 'bytedance/seedream-5.0-pro', 'poster', '1k');
    const [width, height] = size.split('x').map(Number);
    expect(width * height).toBeGreaterThanOrEqual(1024 * 1024);
    expect(width * height).toBeLessThan(2048 * 2048);
    expect(width).toBe(height);
    expect(width % 16).toBe(0);
  });

  it('keeps the 2K tier for seedream when quality is 2k', () => {
    expect(resolveImageSize('1:1', 'bytedance/seedream-5.0-pro', 'poster', '2k')).toBe(
      '2048x2048',
    );
  });

  it('clamps seedream 4k down to the 2K tier', () => {
    expect(resolveImageSize('1:1', 'bytedance/seedream-5.0-pro', 'poster', '4k')).toBe(
      '2048x2048',
    );
  });

  it('keeps seedream 1K sizes within the model area bounds for wide ratios', () => {
    const size = resolveImageSize('16:9', 'bytedance/seedream-5.0-pro', 'poster', '1k');
    const [width, height] = size.split('x').map(Number);
    expect(width * height).toBeGreaterThanOrEqual(1024 * 1024);
    expect(width * height).toBeLessThanOrEqual(2048 * 2048);
    expect(width % 16).toBe(0);
    expect(height % 16).toBe(0);
    expect(width / height).toBeCloseTo(16 / 9, 1);
  });

  it('reports which models accept explicit pixel sizes', () => {
    expect(modelSupportsExplicitImageSize('openai/gpt-image-2')).toBe(true);
    expect(modelSupportsExplicitImageSize('recraft/recraft-v4.1')).toBe(true);
    expect(modelSupportsExplicitImageSize('google/gemini-3.1-flash-image')).toBe(false);
  });

  it('lists unique supported sizes for gpt-image at the 1K tier', () => {
    const sizes = listSupportedImageSizes('openai/gpt-image-2', '1k');
    expect(sizes.map((size) => size.label)).toContain('1024×1024');
    expect(sizes.map((size) => size.label)).toContain('1088×608');
    expect(sizes.every((size) => size.width * size.height <= 2048 * 2048)).toBe(true);
  });

  it('lists larger gpt-image sizes at the 2K tier', () => {
    const sizes = listSupportedImageSizes('openai/gpt-image-2', '2k');
    expect(sizes.map((size) => size.label)).toContain('2048×2048');
    expect(sizes.map((size) => size.label)).toContain('2048×1152');
  });

  it('keeps the artboard aspect ratio for blueprint sizes', () => {
    for (const artboard of [
      { width: 720, height: 900 },
      { width: 794, height: 1123 },
      { width: 1155, height: 650 },
      { width: 1080, height: 1080 },
      { width: 900, height: 720 },
    ]) {
      const size = resolveArtboardImageSize(artboard);
      const [width, height] = size.split('x').map(Number);
      expect(width % 16).toBe(0);
      expect(height % 16).toBe(0);
      expect(Math.max(width, height)).toBeLessThanOrEqual(3840);
      expect(width * height).toBeGreaterThanOrEqual(655_360);
      expect(width * height).toBeLessThanOrEqual(8_294_400);
      const drift =
        Math.abs(width / height - artboard.width / artboard.height) /
        (artboard.width / artboard.height);
      expect(drift).toBeLessThan(0.01);
    }
  });

  it('hits the exact ratio when the artboard reduces to a clean ratio', () => {
    const size = resolveArtboardImageSize({ width: 720, height: 900 });
    const [width, height] = size.split('x').map(Number);
    expect(width / height).toBe(0.8);
  });

  it('scales blueprint sizes with the quality tier', () => {
    const oneK = resolveArtboardImageSize({ width: 720, height: 900 }, '1k');
    const twoK = resolveArtboardImageSize({ width: 720, height: 900 }, '2k');
    const [, oneKHeight] = oneK.split('x').map(Number);
    const [, twoKHeight] = twoK.split('x').map(Number);
    expect(twoKHeight).toBeGreaterThan(oneKHeight);
  });

  it('snaps custom pixels to the nearest supported size for the quality tier', () => {
    expect(nearestSupportedImageSize(1200, 1200, 'openai/gpt-image-2', '1k')).toMatchObject({
      width: 1024,
      height: 1024,
    });
    expect(nearestSupportedImageSize(1600, 900, 'openai/gpt-image-2', '1k')).toMatchObject({
      width: 1088,
      height: 608,
    });
    expect(nearestSupportedImageSize(2200, 2200, 'openai/gpt-image-2', '2k')).toMatchObject({
      width: 2048,
      height: 2048,
    });
  });
});
