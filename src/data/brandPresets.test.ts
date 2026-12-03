import { describe, expect, it } from 'vitest';
import { brandPresets } from './brandPresets';

const EXPECTED_IDS = [
  'business',
  'ecommerce',
  'minimalist',
  'education',
  'illustration',
  'cartoon',
  'gaming',
  'photography',
  'cinematic',
  'solid-color',
  'dark',
  'classic',
];

describe('brandPresets', () => {
  it('keeps the existing style ids in their existing order', () => {
    expect(brandPresets.map((preset) => preset.id)).toEqual(EXPECTED_IDS);
  });

  it('provides a complete read-only brand for every preset', () => {
    for (const preset of brandPresets) {
      expect(preset.kind).toBe('preset');
      expect(preset.guidelines.style).toBeTruthy();
      expect(preset.guidelines.notes?.length).toBeGreaterThan(40);
      expect(preset.defaultFont).toBeTruthy();
      expect(preset.fonts.length).toBeGreaterThan(0);
      expect(preset.brandColors.length).toBeGreaterThanOrEqual(3);
      expect(preset.brandColors).toContain(preset.textColor);
      expect(preset.brandColors).toContain(preset.shapeColor);
      expect(preset.chartExtensionColors.length).toBeGreaterThan(0);
    }
  });
});
