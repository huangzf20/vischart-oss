import { describe, expect, it } from 'vitest';
import { canvasColorPaletteGroups, lightenColor, parseGradientCss } from './colorPalettes';

describe('canvasColorPaletteGroups', () => {
  it('groups hues, trends, moods, and seasons in that order', () => {
    expect(canvasColorPaletteGroups.map((group) => group.name)).toEqual([
      'Gray',
      'Red',
      'Orange',
      'Yellow',
      'Green',
      'Cyan',
      'Blue',
      'Purple',
      'Activity',
      'Warm',
      'Cool',
      'Macaron',
      'Cream',
      'Industrial',
      'Pure',
      'Gentle',
      'Sporty',
      'Business',
      'Festive',
      'Spring',
      'Summer',
      'Autumn',
      'Winter',
    ]);
  });

  it('offers exactly nine normalized hex colors per group', () => {
    for (const group of canvasColorPaletteGroups) {
      expect(group.colors, group.name).toHaveLength(9);
      for (const color of group.colors) {
        expect(color, `${group.name} ${color}`).toMatch(/^#[0-9a-f]{6}$/);
      }
      expect(new Set(group.colors).size, group.name).toBe(9);
    }
  });

  it('runs the Gray palette from pure white to pure black', () => {
    const gray = canvasColorPaletteGroups.find((group) => group.id === 'gray');
    expect(gray?.colors[0]).toBe('#ffffff');
    expect(gray?.colors.at(-1)).toBe('#000000');
  });

  it('keeps group ids unique so React keys stay stable', () => {
    const ids = canvasColorPaletteGroups.map((group) => group.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the four signature themes original and separate from every other palette', () => {
    const signatureIds = new Set(['purple', 'warm', 'cool', 'activity']);
    const signatureColors = canvasColorPaletteGroups
      .filter((group) => signatureIds.has(group.id))
      .flatMap((group) => group.colors);
    const otherColors = new Set(
      canvasColorPaletteGroups
        .filter((group) => !signatureIds.has(group.id))
        .flatMap((group) => group.colors),
    );

    expect(new Set(signatureColors).size).toBe(36);
    expect(signatureColors.every((color) => !otherColors.has(color))).toBe(true);
    expect(canvasColorPaletteGroups.find((group) => group.id === 'purple')?.colors).toEqual([
      '#fbf4ff',
      '#ead8ff',
      '#d2aff4',
      '#b77de0',
      '#974fc5',
      '#752da5',
      '#561c7f',
      '#391252',
      '#200a30',
    ]);
  });
});

describe('lightenColor', () => {
  it('returns the same color when amount is 0', () => {
    expect(lightenColor('#3366cc', 0)).toBe('#3366cc');
  });

  it('returns white when amount is 1', () => {
    expect(lightenColor('#3366cc', 1)).toBe('#ffffff');
  });

  it('mixes toward white for intermediate amounts', () => {
    expect(lightenColor('#000000', 0.5)).toBe('#808080');
  });

  it('clamps out-of-range amounts', () => {
    expect(lightenColor('#000000', 2)).toBe('#ffffff');
    expect(lightenColor('#204060', -1)).toBe('#204060');
  });

  it('passes non-hex input through unchanged', () => {
    expect(lightenColor('rgba(0,0,0,0.5)', 0.5)).toBe('rgba(0,0,0,0.5)');
  });
});

describe('parseGradientCss', () => {
  it('evenly spaces rgba stops when CSS omits percentages', () => {
    const parsed = parseGradientCss(
      'linear-gradient(90deg, rgba(4,20,42,0.98), rgba(7,15,32,0.96))',
    );
    expect(parsed).toMatchObject({
      type: 'linear',
      angle: 90,
      stops: [
        { color: 'rgba(4,20,42,0.98)', offset: 0 },
        { color: 'rgba(7,15,32,0.96)', offset: 100 },
      ],
    });
  });

  it('still reads explicit stop offsets', () => {
    const parsed = parseGradientCss(
      'linear-gradient(135deg, #ff0000 0%, #0000ff 100%)',
    );
    expect(parsed).toMatchObject({
      type: 'linear',
      angle: 135,
      stops: [
        { color: '#ff0000', offset: 0 },
        { color: '#0000ff', offset: 100 },
      ],
    });
  });
});
