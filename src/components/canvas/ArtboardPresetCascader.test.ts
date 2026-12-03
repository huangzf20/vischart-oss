import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCustomPx } from './ArtboardPresetCascader';

const cascaderUrl = new URL('./ArtboardPresetCascader.tsx', import.meta.url);
const cascaderSource = existsSync(cascaderUrl) ? readFileSync(cascaderUrl, 'utf8') : '';

describe('parseCustomPx', () => {
  it('rejects empty or invalid values', () => {
    expect(parseCustomPx('')).toBeNull();
    expect(parseCustomPx('   ')).toBeNull();
    expect(parseCustomPx('-')).toBeNull();
    expect(parseCustomPx('abc')).toBeNull();
    expect(parseCustomPx('0')).toBeNull();
    expect(parseCustomPx('-12')).toBeNull();
  });

  it('parses positive pixel sizes', () => {
    expect(parseCustomPx('1')).toBe(1);
    expect(parseCustomPx('1080')).toBe(1080);
    expect(parseCustomPx(' 1920 ')).toBe(1920);
    expect(parseCustomPx('100.6')).toBe(101);
  });
});

describe('ArtboardPresetCascader empty labels', () => {
  it('keeps Custom for inspector and Layout for composer when unmatched', () => {
    expect(cascaderSource).toContain(
      "placeholder ?? (isComposer ? 'Layout' : 'Custom')",
    );
  });
});
