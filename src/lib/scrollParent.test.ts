/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { getScrollParent, hasMoreItems, hasMorePages } from './scrollParent';

describe('getScrollParent', () => {
  it('returns the nearest ancestor with overflow scroll/auto', () => {
    const outer = document.createElement('div');
    const middle = document.createElement('div');
    const inner = document.createElement('div');
    outer.append(middle);
    middle.append(inner);
    document.body.append(outer);

    Object.defineProperty(middle, 'scrollHeight', { configurable: true, value: 200 });
    Object.defineProperty(middle, 'clientHeight', { configurable: true, value: 100 });
    middle.style.overflowY = 'auto';

    expect(getScrollParent(inner)).toBe(middle);

    outer.remove();
  });

  it('returns null when no scrollable ancestor exists', () => {
    const parent = document.createElement('div');
    const child = document.createElement('div');
    parent.append(child);
    document.body.append(parent);

    expect(getScrollParent(child)).toBeNull();

    parent.remove();
  });
});

describe('hasMorePages / hasMoreItems', () => {
  it('reports remaining Unsplash / asset pages', () => {
    expect(hasMorePages(1, 3)).toBe(true);
    expect(hasMorePages(3, 3)).toBe(false);
    expect(hasMoreItems(20, 21)).toBe(true);
    expect(hasMoreItems(21, 21)).toBe(false);
  });
});
