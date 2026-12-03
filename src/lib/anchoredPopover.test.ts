import { describe, expect, it } from 'vitest';
import { computeAnchoredPopoverPosition } from './anchoredPopover';

const viewport = { height: 800, width: 1280 };

describe('computeAnchoredPopoverPosition', () => {
  it('places the panel below the anchor aligned to its left edge', () => {
    const position = computeAnchoredPopoverPosition({
      anchor: { bottom: 120, left: 200, right: 320, top: 88 },
      popover: { height: 300, width: 320 },
      viewport,
    });

    expect(position).toEqual({ left: 200, top: 126 });
  });

  it('aligns to the anchor right edge when requested', () => {
    const position = computeAnchoredPopoverPosition({
      align: 'end',
      anchor: { bottom: 120, left: 600, right: 720, top: 88 },
      popover: { height: 200, width: 320 },
      viewport,
    });

    expect(position.left).toBe(400);
  });

  it('flips above the anchor when the panel would overflow the bottom', () => {
    const position = computeAnchoredPopoverPosition({
      anchor: { bottom: 700, left: 200, right: 320, top: 664 },
      popover: { height: 300, width: 320 },
      viewport,
    });

    expect(position.top).toBe(358);
  });

  it('shifts the panel left when it would overflow the right edge', () => {
    const position = computeAnchoredPopoverPosition({
      anchor: { bottom: 120, left: 1180, right: 1260, top: 88 },
      popover: { height: 200, width: 320 },
      viewport,
    });

    expect(position.left).toBe(940);
  });

  it('clamps to the viewport margins when the panel cannot fit', () => {
    const position = computeAnchoredPopoverPosition({
      anchor: { bottom: 760, left: 40, right: 120, top: 730 },
      popover: { height: 900, width: 1400 },
      viewport,
    });

    expect(position).toEqual({ left: 12, top: 48 });
  });
});
