import { describe, expect, it } from 'vitest';
import {
  elementAxisAlignedBounds,
  hitTestMarquee,
  normalizeMarqueeRect,
  resolveMarqueeSelection,
  rectsIntersect,
} from './canvasMarquee';

describe('normalizeMarqueeRect', () => {
  it('keeps a drag from top-left to bottom-right', () => {
    expect(
      normalizeMarqueeRect({ x: 10, y: 20 }, { x: 40, y: 50 }),
    ).toEqual({ x: 10, y: 20, width: 30, height: 30 });
  });

  it('normalizes a drag from bottom-right to top-left', () => {
    expect(
      normalizeMarqueeRect({ x: 40, y: 50 }, { x: 10, y: 20 }),
    ).toEqual({ x: 10, y: 20, width: 30, height: 30 });
  });
});

describe('elementAxisAlignedBounds', () => {
  it('returns the frame for unrotated elements', () => {
    expect(
      elementAxisAlignedBounds({
        x: 10,
        y: 20,
        width: 100,
        height: 40,
        rotation: 0,
      }),
    ).toEqual({ x: 10, y: 20, width: 100, height: 40 });
  });

  it('expands bounds for a 45-degree square', () => {
    const bounds = elementAxisAlignedBounds({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 45,
    });
    // Rotated square's AABB is larger than the axis-aligned frame.
    expect(bounds.width).toBeCloseTo(100 * Math.SQRT2, 5);
    expect(bounds.height).toBeCloseTo(100 * Math.SQRT2, 5);
    expect(bounds.x).toBeCloseTo(50 - (100 * Math.SQRT2) / 2, 5);
    expect(bounds.y).toBeCloseTo(50 - (100 * Math.SQRT2) / 2, 5);
  });
});

describe('rectsIntersect', () => {
  it('detects overlap and separation', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 5, y: 5, width: 10, height: 10 },
      ),
    ).toBe(true);
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 10, y: 0, width: 10, height: 10 },
      ),
    ).toBe(false);
  });
});

describe('hitTestMarquee', () => {
  const elements = [
    { id: 'a', x: 0, y: 0, width: 50, height: 50, rotation: 0 },
    { id: 'b', x: 100, y: 100, width: 50, height: 50, rotation: 0 },
    { id: 'c', x: 0, y: 0, width: 100, height: 100, rotation: 45 },
  ];

  it('returns ids whose AABB intersects the marquee', () => {
    expect(
      hitTestMarquee({ x: 10, y: 10, width: 20, height: 20 }, elements),
    ).toEqual(['a', 'c']);
  });

  it('can hit a rotated element outside its unrotated frame', () => {
    // Corner of the 45° square sticks out past x=100 of the unrotated frame.
    expect(
      hitTestMarquee({ x: 105, y: 45, width: 10, height: 10 }, elements),
    ).toEqual(['c']);
  });
});

describe('resolveMarqueeSelection', () => {
  it('replaces selection with hit ids', () => {
    expect(
      resolveMarqueeSelection({
        hitIds: ['b', 'c'],
        baselineSelectedIds: ['a'],
        additive: false,
      }),
    ).toEqual(['b', 'c']);
  });

  it('returns empty selection when replace hits nothing', () => {
    expect(
      resolveMarqueeSelection({
        hitIds: [],
        baselineSelectedIds: ['a'],
        additive: false,
      }),
    ).toEqual([]);
  });

  it('toggles hit ids against the baseline and leaves outsiders alone', () => {
    expect(
      resolveMarqueeSelection({
        hitIds: ['a', 'c'],
        baselineSelectedIds: ['a', 'b'],
        additive: true,
      }),
    ).toEqual(['b', 'c']);
  });

  it('keeps baseline when toggle hits nothing', () => {
    expect(
      resolveMarqueeSelection({
        hitIds: [],
        baselineSelectedIds: ['a', 'b'],
        additive: true,
      }),
    ).toEqual(['a', 'b']);
  });
});
