import { describe, expect, it } from 'vitest';
import { getLeftAnchoredContextMenuPosition } from './contextMenuPosition';

describe('getLeftAnchoredContextMenuPosition', () => {
  it('aligns the menu right edge to the left of the pointer', () => {
    expect(getLeftAnchoredContextMenuPosition(786, 240)).toEqual({
      left: 780,
      top: 240,
      transform: 'translateX(-100%)',
    });
  });

  it('opens upward when the menu would overflow the bottom of the viewport', () => {
    expect(
      getLeftAnchoredContextMenuPosition(786, 700, {
        menuHeight: 320,
        viewportHeight: 800,
        margin: 8,
      }),
    ).toEqual({
      left: 780,
      top: 700,
      transform: 'translate(-100%, -100%)',
    });
  });

  it('keeps opening downward when there is enough space below', () => {
    expect(
      getLeftAnchoredContextMenuPosition(786, 200, {
        menuHeight: 320,
        viewportHeight: 800,
        margin: 8,
      }),
    ).toEqual({
      left: 780,
      top: 200,
      transform: 'translateX(-100%)',
    });
  });

  it('clamps to the top margin when flipping upward would overflow the top', () => {
    expect(
      getLeftAnchoredContextMenuPosition(786, 100, {
        menuHeight: 320,
        viewportHeight: 300,
        margin: 8,
      }),
    ).toEqual({
      left: 780,
      top: 8,
      transform: 'translateX(-100%)',
    });
  });
});
