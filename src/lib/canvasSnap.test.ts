import { describe, expect, it } from 'vitest';
import { boundsOfFrames, snapMoveFrame } from './canvasSnap';

const artboard = { width: 800, height: 600 };

describe('boundsOfFrames', () => {
  it('returns the axis-aligned union of frames', () => {
    expect(
      boundsOfFrames([
        { x: 10, y: 20, width: 100, height: 50 },
        { x: 80, y: 40, width: 40, height: 80 },
      ]),
    ).toEqual({ x: 10, y: 20, width: 110, height: 100 });
  });
});

describe('snapMoveFrame', () => {
  it('does not change position when nothing is within threshold', () => {
    const result = snapMoveFrame(
      { x: 40, y: 40, width: 100, height: 80 },
      [{ x: 300, y: 300, width: 50, height: 50 }],
      artboard,
      6,
    );
    expect(result.x).toBe(40);
    expect(result.y).toBe(40);
    expect(result.guides).toEqual([]);
  });

  it('snaps left edge to another element left edge and emits a vertical guide', () => {
    const result = snapMoveFrame(
      { x: 104, y: 50, width: 100, height: 80 },
      [{ x: 100, y: 200, width: 60, height: 40 }],
      artboard,
      6,
    );
    expect(result.x).toBe(100);
    expect(result.y).toBe(50);
    expect(result.guides).toContainEqual(
      expect.objectContaining({
        orientation: 'vertical',
        position: 100,
      }),
    );
  });

  it('snaps horizontal centers together', () => {
    const result = snapMoveFrame(
      { x: 92, y: 10, width: 100, height: 40 },
      [{ x: 100, y: 200, width: 80, height: 40 }],
      artboard,
      6,
    );
    // other centerX = 140; moving center 142 → snap to 140 → x = 90
    expect(result.x).toBe(90);
    expect(result.guides.some((g) => g.orientation === 'vertical' && g.position === 140)).toBe(
      true,
    );
  });

  it('snaps to artboard vertical center', () => {
    const result = snapMoveFrame(
      { x: 352, y: 20, width: 100, height: 40 },
      [],
      artboard,
      6,
    );
    // artboard centerX = 400; moving center → x = 350
    expect(result.x).toBe(350);
    expect(result.guides.some((g) => g.orientation === 'vertical' && g.position === 400)).toBe(
      true,
    );
  });

  it('snaps top edge to artboard top', () => {
    const result = snapMoveFrame(
      { x: 20, y: 4, width: 100, height: 40 },
      [],
      artboard,
      6,
    );
    expect(result.y).toBe(0);
    expect(result.guides.some((g) => g.orientation === 'horizontal' && g.position === 0)).toBe(
      true,
    );
  });

  it('picks the closest candidate when multiple edges are in range', () => {
    const result = snapMoveFrame(
      { x: 98, y: 10, width: 100, height: 40 },
      [
        { x: 100, y: 200, width: 50, height: 40 },
        { x: 205, y: 200, width: 50, height: 40 },
      ],
      artboard,
      6,
    );
    // left→100 is |delta|=2; right→205 is |delta|=7 (out) or right edge at 198 vs 205 = 7 > 6
    // left→100 wins
    expect(result.x).toBe(100);
  });

  it('can snap both axes at once', () => {
    const result = snapMoveFrame(
      { x: 103, y: 197, width: 80, height: 60 },
      [{ x: 100, y: 200, width: 40, height: 40 }],
      artboard,
      6,
    );
    expect(result.x).toBe(100);
    expect(result.y).toBe(200);
    expect(result.guides.some((g) => g.orientation === 'vertical')).toBe(true);
    expect(result.guides.some((g) => g.orientation === 'horizontal')).toBe(true);
  });
});
