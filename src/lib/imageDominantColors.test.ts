import { describe, expect, it } from 'vitest';
import { extractDominantColorsFromPixels } from './imageDominantColors';

function pixels(
  entries: Array<[red: number, green: number, blue: number, alpha?: number, count?: number]>,
): Uint8ClampedArray {
  return new Uint8ClampedArray(
    entries.flatMap(([red, green, blue, alpha = 255, count = 1]) =>
      Array.from({ length: count }, () => [red, green, blue, alpha]).flat(),
    ),
  );
}

describe('extractDominantColorsFromPixels', () => {
  it('filters white and transparent pixels while preserving black', () => {
    const result = extractDominantColorsFromPixels(
      pixels([
        [255, 255, 255, 255, 20],
        [248, 249, 250, 255, 10],
        [255, 0, 0, 0, 20],
        [0, 0, 0, 255, 8],
        [20, 100, 220, 255, 6],
      ]),
    );

    expect(result).toContain('#000000');
    expect(result).toContain('#1464dc');
    expect(result).not.toContain('#ffffff');
    expect(result).toHaveLength(2);
  });

  it('returns at most five colors ordered by pixel population', () => {
    const result = extractDominantColorsFromPixels(
      pixels([
        [220, 20, 60, 255, 30],
        [30, 144, 255, 255, 24],
        [255, 165, 0, 255, 18],
        [50, 205, 50, 255, 12],
        [138, 43, 226, 255, 10],
        [255, 215, 0, 255, 4],
      ]),
      5,
    );

    expect(result).toHaveLength(5);
    expect(result[0]).toBe('#dc143c');
    expect(result).not.toContain('#ffd700');
  });

  it('merges nearby shades into one representative color', () => {
    const result = extractDominantColorsFromPixels(
      pixels([
        [200, 30, 40, 255, 10],
        [204, 34, 44, 255, 10],
      ]),
      5,
    );

    expect(result).toEqual(['#ca202a']);
  });
});
