import { describe, expect, it } from 'vitest';
import {
  ARTBOARD_PRESET_GROUPS,
  DEFAULT_ARTBOARD_PRESET_ID,
  findMatchingPreset,
  flattenArtboardPresets,
  getDefaultArtboardPreset,
  getDefaultArtboardSize,
  resolvePresetSize,
} from './artboardPresets';

describe('artboardPresets', () => {
  it('defaults to Poster Normal', () => {
    expect(DEFAULT_ARTBOARD_PRESET_ID).toBe('poster-normal');
    expect(getDefaultArtboardPreset().id).toBe('poster-normal');
    expect(getDefaultArtboardSize(96)).toEqual({ width: 794, height: 1123 });
  });

  it('keeps the same catalog for canvas Size and Compose Layout', () => {
    expect(ARTBOARD_PRESET_GROUPS.map((group) => group.id)).toEqual([
      'poster',
      'presentation',
      'print',
      'instagram',
      'x',
      'tiktok',
      'facebook',
      'youtube',
    ]);
  });

  it('resolves pixel presets to px unit', () => {
    const reel = flattenArtboardPresets().find((preset) => preset.id === 'ig-reel');
    expect(reel).toBeDefined();
    expect(resolvePresetSize(reel!, 96)).toEqual({
      displayUnit: 'px',
      width: 1080,
      height: 1920,
    });
  });

  it('resolves Print A4 flyer at 96 and 300 dpi', () => {
    const flyer = flattenArtboardPresets().find((preset) => preset.id === 'print-a4-flyer');
    expect(flyer).toBeDefined();
    expect(resolvePresetSize(flyer!, 96)).toEqual({
      displayUnit: 'mm',
      width: Math.round(210 * (96 / 25.4)),
      height: Math.round(297 * (96 / 25.4)),
    });
    expect(resolvePresetSize(flyer!, 300)).toEqual({
      displayUnit: 'mm',
      width: Math.round(210 * (300 / 25.4)),
      height: Math.round(297 * (300 / 25.4)),
    });
  });

  it('matches known size and returns null for custom', () => {
    expect(findMatchingPreset({ width: 1920, height: 1080 }, 96)?.id).toBe('ppt-16-9');
    expect(findMatchingPreset({ width: 721, height: 901 }, 96)).toBeNull();
  });

  it('includes X landscape and portrait presets after Instagram', () => {
    const instagramIndex = ARTBOARD_PRESET_GROUPS.findIndex(
      (group) => group.id === 'instagram',
    );
    expect(ARTBOARD_PRESET_GROUPS[instagramIndex + 1]?.id).toBe('x');
    expect(findMatchingPreset({ width: 1600, height: 900 }, 96)?.id).toBe(
      'x-landscape',
    );
    expect(findMatchingPreset({ width: 1200, height: 1500 }, 96)?.id).toBe(
      'x-portrait',
    );
  });
});
