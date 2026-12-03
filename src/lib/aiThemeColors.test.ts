import { describe, expect, it } from 'vitest';
import { AI_THEME_COLOR_MAX, themeColorsFromBrand } from './aiThemeColors';
import type { ResolvedBrand } from './brandModel';

function brand(
  brandColors: string[],
  chartExtensionColors: string[] = [],
): ResolvedBrand {
  return {
    id: 'brand-1',
    kind: 'custom',
    name: 'Test',
    guidelines: {},
    fonts: [],
    defaultFont: null,
    brandColors,
    chartExtensionColors,
    chartFonts: {},
    textColor: null,
    shapeColor: null,
    mapAreaColor: null,
    mapBorderColor: null,
  };
}

describe('themeColorsFromBrand', () => {
  it('returns at most three colors, brand colors first', () => {
    expect(AI_THEME_COLOR_MAX).toBe(3);
    expect(
      themeColorsFromBrand(
        brand(['#111111', '#222222'], ['#333333', '#444444']),
      ),
    ).toEqual(['#111111', '#222222', '#333333']);
  });

  it('returns an empty list when there is no brand', () => {
    expect(themeColorsFromBrand(null)).toEqual([]);
  });
});
