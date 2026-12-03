import { describe, expect, it } from 'vitest';
import {
  coverImageCrop,
  hasImageStyling,
  imageAdjustmentsFilter,
  imageBlurInset,
  imageCropBackgroundLayout,
  imageCropSourceRect,
  imageTemperatureTint,
  imageVignetteCss,
  isFullImageCrop,
  normalizeImageCrop,
  resolveImageAdjustments,
  resolveImageBorder,
  resolveImageOpacity,
  resolveImageVignette,
} from './imageStyle';

describe('resolveImageBorder', () => {
  it('falls back to a transparent-looking default border', () => {
    expect(resolveImageBorder({})).toEqual({
      color: '#ffffff',
      radius: 0,
      shadow: 'none',
      width: 0,
    });
  });

  it('keeps provided values and clamps negatives', () => {
    expect(
      resolveImageBorder({
        border: { color: '#123456', radius: -8, shadow: 'medium', width: 3 },
      }),
    ).toEqual({ color: '#123456', radius: 0, shadow: 'medium', width: 3 });
  });
});

describe('resolveImageAdjustments', () => {
  it('defaults to a neutral adjustment set', () => {
    expect(resolveImageAdjustments({})).toEqual({
      blur: 0,
      brightness: 0,
      hue: 0,
      saturation: 0,
      temperature: 0,
    });
  });

  it('clamps out-of-range values', () => {
    expect(
      resolveImageAdjustments({
        adjustments: {
          blur: 99,
          brightness: 300,
          hue: -400,
          saturation: -250,
          temperature: 250,
        },
      }),
    ).toEqual({
      blur: 20,
      brightness: 100,
      hue: -180,
      saturation: -100,
      temperature: 100,
    });
  });
});

describe('imageAdjustmentsFilter', () => {
  it('returns undefined when nothing is adjusted', () => {
    expect(imageAdjustmentsFilter(resolveImageAdjustments({}))).toBeUndefined();
  });

  it('builds a filter string for brightness, saturation, hue and blur', () => {
    const filter = imageAdjustmentsFilter(
      resolveImageAdjustments({
        adjustments: { blur: 4, brightness: 20, hue: 30, saturation: -40 },
      }),
    );
    expect(filter).toBe(
      'brightness(1.200) saturate(0.600) hue-rotate(30deg) blur(4px)',
    );
  });

  it('ignores temperature (handled by a blended overlay)', () => {
    expect(
      imageAdjustmentsFilter(resolveImageAdjustments({ adjustments: { temperature: 80 } })),
    ).toBeUndefined();
  });
});

describe('imageBlurInset', () => {
  it('bleeds the image layer only when blurred', () => {
    expect(imageBlurInset(resolveImageAdjustments({}))).toBe(0);
    expect(imageBlurInset(resolveImageAdjustments({ adjustments: { blur: 3 } }))).toBe(6);
  });
});

describe('imageTemperatureTint', () => {
  it('returns null at neutral temperature', () => {
    expect(imageTemperatureTint(resolveImageAdjustments({}))).toBeNull();
  });

  it('tints warm and cool with opposite hues', () => {
    const warm = imageTemperatureTint(
      resolveImageAdjustments({ adjustments: { temperature: 100 } }),
    );
    const cool = imageTemperatureTint(
      resolveImageAdjustments({ adjustments: { temperature: -50 } }),
    );
    expect(warm).toEqual({ color: '#ff9b3d', opacity: 0.45 });
    expect(cool?.color).toBe('#3da5ff');
    expect(cool?.opacity).toBeCloseTo(0.225, 5);
  });
});

describe('imageVignetteCss', () => {
  it('is absent when the vignette is off', () => {
    expect(imageVignetteCss(0)).toBeUndefined();
  });

  it('darkens the edges proportionally to the amount', () => {
    expect(imageVignetteCss(100)).toBe(
      'radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 18%, rgba(0, 0, 0, 0.850) 100%)',
    );
  });
});

describe('resolveImageVignette', () => {
  it('clamps to 0…100', () => {
    expect(resolveImageVignette({})).toBe(0);
    expect(resolveImageVignette({ vignette: 140 })).toBe(100);
    expect(resolveImageVignette({ vignette: -5 })).toBe(0);
  });
});

describe('resolveImageOpacity', () => {
  it('defaults to fully opaque', () => {
    expect(resolveImageOpacity({})).toBe(1);
  });

  it('clamps to 0…1', () => {
    expect(resolveImageOpacity({ opacity: 0.4 })).toBe(0.4);
    expect(resolveImageOpacity({ opacity: 2 })).toBe(1);
    expect(resolveImageOpacity({ opacity: -0.5 })).toBe(0);
  });
});

describe('normalizeImageCrop', () => {
  it('drops a crop that keeps the whole image', () => {
    expect(normalizeImageCrop({ x: 0, y: 0, width: 1, height: 1 })).toBeUndefined();
  });

  it('clamps the crop inside the image', () => {
    expect(normalizeImageCrop({ x: 0.9, y: -0.2, width: 0.5, height: 0.5 })).toEqual({
      x: 0.5,
      y: 0,
      width: 0.5,
      height: 0.5,
    });
  });
});

describe('isFullImageCrop', () => {
  it('treats a missing crop as full', () => {
    expect(isFullImageCrop(undefined)).toBe(true);
    expect(isFullImageCrop({ x: 0.1, y: 0, width: 0.8, height: 1 })).toBe(false);
  });
});

describe('coverImageCrop', () => {
  it('crops the sides of a wide image inside a square frame', () => {
    expect(
      coverImageCrop({ width: 400, height: 200 }, { width: 100, height: 100 }),
    ).toEqual({ x: 0.25, y: 0, width: 0.5, height: 1 });
  });

  it('keeps the whole image when aspect ratios match', () => {
    expect(
      coverImageCrop({ width: 400, height: 200 }, { width: 200, height: 100 }),
    ).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });
});

describe('imageCropBackgroundLayout', () => {
  it('scales and offsets the background so the crop fills the frame', () => {
    expect(
      imageCropBackgroundLayout(
        { x: 0.25, y: 0.5, width: 0.5, height: 0.5 },
        { width: 200, height: 100 },
      ),
    ).toEqual({ positionX: -100, positionY: -100, sizeWidth: 400, sizeHeight: 200 });
  });

  it('shifts the layout by the blur bleed', () => {
    const layout = imageCropBackgroundLayout(
      { x: 0.5, y: 0, width: 0.5, height: 1 },
      { width: 100, height: 100 },
      6,
    );
    expect(layout).toEqual({
      positionX: -94,
      positionY: 6,
      sizeWidth: 200,
      sizeHeight: 100,
    });
  });
});

describe('imageCropSourceRect', () => {
  it('maps the normalized crop onto natural pixels', () => {
    expect(
      imageCropSourceRect(
        { x: 0.25, y: 0.5, width: 0.5, height: 0.25 },
        { width: 800, height: 400 },
      ),
    ).toEqual({ x: 200, y: 200, width: 400, height: 100 });
  });
});

describe('crop parity between the canvas view and export', () => {
  it('shows the same source pixels through CSS background metrics and drawImage', () => {
    const crop = { x: 0.2, y: 0.1, width: 0.4, height: 0.3 };
    const natural = { width: 1000, height: 800 };
    const frame = { width: 320, height: 180 };

    const layout = imageCropBackgroundLayout(crop, frame);
    const source = imageCropSourceRect(crop, natural);

    // The frame's left/top edge lands on the same source pixel …
    expect((-layout.positionX / layout.sizeWidth) * natural.width).toBeCloseTo(source.x, 6);
    expect((-layout.positionY / layout.sizeHeight) * natural.height).toBeCloseTo(source.y, 6);
    // … and spans the same source width/height.
    expect((frame.width / layout.sizeWidth) * natural.width).toBeCloseTo(source.width, 6);
    expect((frame.height / layout.sizeHeight) * natural.height).toBeCloseTo(source.height, 6);
  });
});

describe('hasImageStyling', () => {
  it('is false for a plain image', () => {
    expect(hasImageStyling({})).toBe(false);
  });

  it('is true once any styling is applied', () => {
    expect(hasImageStyling({ vignette: 10 })).toBe(true);
    expect(hasImageStyling({ border: { width: 2 } })).toBe(true);
    expect(hasImageStyling({ crop: { x: 0, y: 0, width: 0.5, height: 1 } })).toBe(true);
    expect(hasImageStyling({ opacity: 0.5 })).toBe(true);
  });
});
