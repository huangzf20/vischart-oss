import { describe, expect, it } from 'vitest';
import {
  compactSlideBackground,
  getSlideBackgroundStyle,
  normalizeCanvasDocument,
  normalizeSlideBackground,
  type CanvasDocument,
  type LegacySlideBackground,
} from './canvasModel';

describe('normalizeSlideBackground', () => {
  it('migrates legacy color to fill', () => {
    expect(normalizeSlideBackground({ kind: 'color', value: '#ff00aa' })).toEqual({
      fill: { kind: 'color', value: '#ff00aa' },
    });
  });

  it('migrates legacy gradient to fill', () => {
    expect(
      normalizeSlideBackground({
        kind: 'gradient',
        value: 'linear-gradient(90deg, #000, #fff)',
      }),
    ).toEqual({
      fill: { kind: 'gradient', value: 'linear-gradient(90deg, #000, #fff)' },
    });
  });

  it('migrates legacy image to image layer', () => {
    expect(
      normalizeSlideBackground({
        kind: 'image',
        src: 'asset:u/a.png',
        fit: 'contain',
        scale: 1.5,
        offsetX: 0.2,
        offsetY: -0.1,
        adjustments: { brightness: 10 },
        vignette: 20,
      }),
    ).toEqual({
      image: {
        src: 'asset:u/a.png',
        fit: 'contain',
        scale: 1.5,
        offsetX: 0.2,
        offsetY: -0.1,
        adjustments: { brightness: 10 },
        vignette: 20,
      },
    });
  });

  it('keeps composite fill + image', () => {
    const composite = {
      fill: { kind: 'color' as const, value: '#112233' },
      image: { src: '/bg.png', fit: 'cover' as const },
    };
    expect(normalizeSlideBackground(composite)).toEqual(composite);
  });

  it('returns undefined for empty or unknown', () => {
    expect(normalizeSlideBackground(undefined)).toBeUndefined();
    expect(normalizeSlideBackground({})).toBeUndefined();
    expect(normalizeSlideBackground(null)).toBeUndefined();
  });
});

describe('compactSlideBackground', () => {
  it('drops empty backgrounds to undefined', () => {
    expect(compactSlideBackground({})).toBeUndefined();
    expect(compactSlideBackground({ fill: undefined, image: undefined })).toBeUndefined();
  });

  it('keeps fill-only or image-only', () => {
    expect(
      compactSlideBackground({ fill: { kind: 'color', value: '#fff' } }),
    ).toEqual({ fill: { kind: 'color', value: '#fff' } });
    expect(compactSlideBackground({ image: { src: '/a.png' } })).toEqual({
      image: { src: '/a.png' },
    });
  });
});

describe('getSlideBackgroundStyle', () => {
  it('returns fill style for color and gradient', () => {
    expect(
      getSlideBackgroundStyle({ fill: { kind: 'color', value: '#abc' } }),
    ).toEqual({ background: '#abc' });
    expect(
      getSlideBackgroundStyle({
        fill: { kind: 'gradient', value: 'linear-gradient(#000,#fff)' },
      }),
    ).toEqual({ background: 'linear-gradient(#000,#fff)' });
  });

  it('returns fill even when image is also present', () => {
    expect(
      getSlideBackgroundStyle({
        fill: { kind: 'color', value: '#112233' },
        image: { src: '/bg.png' },
      }),
    ).toEqual({ background: '#112233' });
  });

  it('returns undefined when there is only an image layer', () => {
    expect(getSlideBackgroundStyle({ image: { src: '/bg.png' } })).toBeUndefined();
  });
});

describe('normalizeCanvasDocument background migration', () => {
  it('migrates legacy slide backgrounds on load', () => {
    const document = {
      activeSlideId: 's1',
      selectedElementIds: [],
      slides: [
        {
          id: 's1',
          name: 'Card 1',
          background: { kind: 'color', value: '#ffeedd' } satisfies LegacySlideBackground,
          elements: [],
        },
        {
          id: 's2',
          name: 'Card 2',
          background: {
            kind: 'image',
            src: '/legacy.png',
            fit: 'cover',
          } satisfies LegacySlideBackground,
          elements: [],
        },
      ],
    } as unknown as CanvasDocument;

    const normalized = normalizeCanvasDocument(document);
    expect(normalized.slides[0]?.background).toEqual({
      fill: { kind: 'color', value: '#ffeedd' },
    });
    expect(normalized.slides[1]?.background).toEqual({
      image: { src: '/legacy.png', fit: 'cover' },
    });
  });
});
