import { describe, expect, it } from 'vitest';
import { resolveTextDecoration } from './textDecoration';

describe('resolveTextDecoration', () => {
  it('returns undefined when neither decoration is enabled', () => {
    expect(resolveTextDecoration()).toBeUndefined();
    expect(resolveTextDecoration(false, false)).toBeUndefined();
  });

  it('returns underline when only underline is enabled', () => {
    expect(resolveTextDecoration(true, false)).toBe('underline');
  });

  it('returns line-through when only strikethrough is enabled', () => {
    expect(resolveTextDecoration(false, true)).toBe('line-through');
  });

  it('returns both decorations when both are enabled', () => {
    expect(resolveTextDecoration(true, true)).toBe('underline line-through');
  });
});
