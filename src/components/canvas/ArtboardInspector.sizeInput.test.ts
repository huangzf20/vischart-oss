import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseArtboardSizeInput } from './ArtboardInspector';

describe('parseArtboardSizeInput', () => {
  it('returns null for empty or invalid intermediate input so the field can be cleared', () => {
    expect(parseArtboardSizeInput('', 'px', 96)).toBeNull();
    expect(parseArtboardSizeInput('   ', 'px', 96)).toBeNull();
    expect(parseArtboardSizeInput('-', 'px', 96)).toBeNull();
    expect(parseArtboardSizeInput('abc', 'px', 96)).toBeNull();
  });

  it('accepts values below the former 320px floor so users can retype after a preset', () => {
    expect(parseArtboardSizeInput('1', 'px', 96)).toBe(1);
    expect(parseArtboardSizeInput('19', 'px', 96)).toBe(19);
    expect(parseArtboardSizeInput('319', 'px', 96)).toBe(319);
  });

  it('converts physical units without rejecting small display values', () => {
    // 1mm at 96dpi ≈ 4px — previously blocked by MIN_ARTBOARD_PX
    expect(parseArtboardSizeInput('1', 'mm', 96)).toBe(4);
  });
});

describe('ArtboardInspector background preview', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'ArtboardInspector.tsx'),
    'utf8',
  );

  it('uses a stable preview transform that ignores zoom and pan', () => {
    expect(source).toContain('backgroundInspectorPreviewTransform(imageBackground)');
    expect(source).not.toMatch(
      /backgroundImageLayerStyle\([\s\S]*?scale:\s*background\.scale/,
    );
  });
});

describe('ArtboardInspector size field commit timing', () => {
  const source = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'ArtboardInspector.tsx'),
    'utf8',
  );

  it('updates draft on change without resizing the artboard', () => {
    const changeHandler = source.match(
      /const handleArtboardFieldChange = [\s\S]*?(?=\n  const handleArtboardFieldBlur)/,
    )?.[0];
    expect(changeHandler).toBeTruthy();
    expect(changeHandler).toContain('setWidthDraft');
    expect(changeHandler).not.toContain('onArtboardChange');
  });

  it('commits artboard size on blur', () => {
    const blurHandler = source.match(
      /const handleArtboardFieldBlur = [\s\S]*?(?=\n  const handleArtboardFieldKeyDown)/,
    )?.[0];
    expect(blurHandler).toBeTruthy();
    expect(blurHandler).toContain('onArtboardChange');
    expect(blurHandler).toContain('parseArtboardSizeInput');
  });

  it('commits on Enter by blurring the size input', () => {
    expect(source).toContain('onKeyDown={handleArtboardFieldKeyDown}');
    expect(source).toMatch(
      /handleArtboardFieldKeyDown[\s\S]*event\.key !== 'Enter'[\s\S]*blur\(\)/,
    );
  });
});
