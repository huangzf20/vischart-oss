import { describe, expect, it } from 'vitest';
import {
  clampSharePageIndex,
  SHARE_CHROME_IDLE_MS,
  shouldShowSharePager,
} from './sharedCanvasPager';

describe('sharedCanvasPager', () => {
  it('hides pager for single page', () => {
    expect(shouldShowSharePager(1)).toBe(false);
    expect(shouldShowSharePager(3)).toBe(true);
  });

  it('clamps page index', () => {
    expect(clampSharePageIndex(-1, 3)).toBe(0);
    expect(clampSharePageIndex(9, 3)).toBe(2);
    expect(clampSharePageIndex(0, 0)).toBe(0);
  });

  it('hides share chrome after five idle seconds', () => {
    expect(SHARE_CHROME_IDLE_MS).toBe(5000);
  });
});
