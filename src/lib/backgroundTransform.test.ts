import { describe, expect, it } from 'vitest';
import {
  BACKGROUND_OFFSET_MAX,
  BACKGROUND_OFFSET_MIN,
  BACKGROUND_SCALE_DEFAULT,
  BACKGROUND_SCALE_MAX,
  BACKGROUND_SCALE_MIN,
  backgroundImageLayerStyle,
  backgroundInspectorPreviewTransform,
  computeBackgroundDrawRect,
  normalizeBackgroundTransform,
  resetBackgroundTransform,
} from './backgroundTransform';

const artboard = { width: 800, height: 600 };
const landscape = { width: 1600, height: 900 };

describe('normalizeBackgroundTransform', () => {
  it('defaults missing fields to cover, scale 1, centered offsets', () => {
    expect(normalizeBackgroundTransform(undefined)).toEqual({
      fit: 'cover',
      scale: BACKGROUND_SCALE_DEFAULT,
      offsetX: 0,
      offsetY: 0,
    });
  });

  it('clamps scale to 0.1…5 and offsets to -1…1', () => {
    expect(
      normalizeBackgroundTransform({
        fit: 'contain',
        scale: 99,
        offsetX: -5,
        offsetY: 5,
      }),
    ).toEqual({
      fit: 'contain',
      scale: BACKGROUND_SCALE_MAX,
      offsetX: BACKGROUND_OFFSET_MIN,
      offsetY: BACKGROUND_OFFSET_MAX,
    });
    expect(
      normalizeBackgroundTransform({
        scale: 0.01,
      }).scale,
    ).toBe(BACKGROUND_SCALE_MIN);
    expect(
      normalizeBackgroundTransform({
        scale: 0.2,
      }).scale,
    ).toBe(0.2);
  });
});

describe('computeBackgroundDrawRect', () => {
  it('centers a cover image at default transform', () => {
    const rect = computeBackgroundDrawRect(artboard, landscape);
    // cover scale = max(800/1600, 600/900) = max(0.5, 0.666...) = 2/3
    expect(rect.width).toBeCloseTo(1600 * (2 / 3));
    expect(rect.height).toBeCloseTo(900 * (2 / 3));
    expect(rect.x).toBeCloseTo((800 - rect.width) / 2);
    expect(rect.y).toBeCloseTo((600 - rect.height) / 2);
  });

  it('scales relative to the fit size from center', () => {
    const base = computeBackgroundDrawRect(artboard, landscape, { scale: 1 });
    const zoomed = computeBackgroundDrawRect(artboard, landscape, { scale: 2 });
    expect(zoomed.width).toBeCloseTo(base.width * 2);
    expect(zoomed.height).toBeCloseTo(base.height * 2);
    expect(zoomed.x).toBeCloseTo((800 - zoomed.width) / 2);
    expect(zoomed.y).toBeCloseTo((600 - zoomed.height) / 2);
  });

  it('allows scale below 1 (shrink inside the artboard)', () => {
    const rect = computeBackgroundDrawRect(artboard, landscape, { scale: 0.1 });
    const base = computeBackgroundDrawRect(artboard, landscape, { scale: 1 });
    expect(rect.width).toBeCloseTo(base.width * 0.1);
    expect(rect.height).toBeCloseTo(base.height * 0.1);
  });

  it('offset -1 moves the image fully outside to the left', () => {
    const rect = computeBackgroundDrawRect(artboard, landscape, {
      scale: 2,
      offsetX: -1,
      offsetY: 0,
    });
    expect(rect.x).toBeCloseTo(-rect.width);
    expect(rect.y).toBeCloseTo((600 - rect.height) / 2);
  });

  it('offset 1 moves the image fully outside to the right', () => {
    const rect = computeBackgroundDrawRect(artboard, landscape, {
      scale: 2,
      offsetX: 1,
      offsetY: 0,
    });
    expect(rect.x).toBeCloseTo(800);
    expect(rect.y).toBeCloseTo((600 - rect.height) / 2);
  });

  it('offset -1 / 1 on Y moves fully outside top / bottom', () => {
    const top = computeBackgroundDrawRect(artboard, landscape, {
      scale: 2,
      offsetX: 0,
      offsetY: -1,
    });
    expect(top.y).toBeCloseTo(-top.height);

    const bottom = computeBackgroundDrawRect(artboard, landscape, {
      scale: 2,
      offsetX: 0,
      offsetY: 1,
    });
    expect(bottom.y).toBeCloseTo(600);
  });

  it('supports contain fit with letterboxing', () => {
    const centered = computeBackgroundDrawRect(artboard, landscape, {
      fit: 'contain',
    });
    // contain scale = min(0.5, 0.666...) = 0.5 → 800x450, vertically letterboxed
    expect(centered.width).toBeCloseTo(800);
    expect(centered.height).toBeCloseTo(450);
    expect(centered.x).toBeCloseTo(0);
    expect(centered.y).toBeCloseTo(75);
  });

  it('can pan a contained image outside the frame', () => {
    const left = computeBackgroundDrawRect(artboard, landscape, {
      fit: 'contain',
      offsetX: -1,
      offsetY: 0,
    });
    expect(left.x).toBeCloseTo(-left.width);
  });
});

describe('resetBackgroundTransform', () => {
  it('returns default scale and offsets while preserving fit, src and adjustments', () => {
    expect(
      resetBackgroundTransform({
        src: 'asset:u/a.png',
        fit: 'contain',
        scale: 2.5,
        offsetX: 0.4,
        offsetY: -0.2,
        adjustments: { brightness: 12, blur: 3 },
        vignette: 25,
      }),
    ).toEqual({
      src: 'asset:u/a.png',
      fit: 'contain',
      scale: BACKGROUND_SCALE_DEFAULT,
      offsetX: 0,
      offsetY: 0,
      adjustments: { brightness: 12, blur: 3 },
      vignette: 25,
    });
  });
});

describe('backgroundInspectorPreviewTransform', () => {
  it('keeps fit but resets zoom and pan so the properties thumbnail stays stable', () => {
    expect(
      backgroundInspectorPreviewTransform({ fit: 'contain' }),
    ).toEqual({
      fit: 'contain',
      scale: BACKGROUND_SCALE_DEFAULT,
      offsetX: 0,
      offsetY: 0,
    });
  });
});

describe('backgroundImageLayerStyle', () => {
  it('applies CSS filter and expands the box for blur bleed', () => {
    const style = backgroundImageLayerStyle(
      artboard,
      landscape,
      'https://example.com/bg.jpg',
      { fit: 'cover', scale: 1, offsetX: 0, offsetY: 0 },
      { adjustments: { blur: 3, brightness: 20 } },
    );

    expect(style.filter).toContain('blur(3px)');
    expect(style.filter).toContain('brightness(1.200)');
    // cover 1600×900 into 800×600 → draw 1066.67×600; bleed = ceil(3*2)=6
    expect(style.left).toBeCloseTo((800 - (1600 * (600 / 900))) / 2 - 6);
    expect(style.top).toBe(-6);
    expect(style.width).toBeCloseTo(1600 * (600 / 900) + 12);
    expect(style.height).toBe(612);
  });
});
