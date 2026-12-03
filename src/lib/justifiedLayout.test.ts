import { describe, expect, it } from 'vitest';
import { clampAspectRatio, layoutJustifiedRows } from './justifiedLayout';

describe('justifiedLayout', () => {
  it('clampAspectRatio guards invalid values', () => {
    expect(clampAspectRatio(NaN)).toBeCloseTo(4 / 3);
    expect(clampAspectRatio(0)).toBeCloseTo(4 / 3);
    expect(clampAspectRatio(2)).toBe(2);
  });

  it('fills completed rows to container width', () => {
    const result = layoutJustifiedRows(
      [
        { id: 'a', aspectRatio: 1 },
        { id: 'b', aspectRatio: 1 },
        { id: 'c', aspectRatio: 1 },
      ],
      430,
      { gap: 10, targetRowHeight: 200 },
    );

    expect(result.rows.length).toBeGreaterThanOrEqual(1);
    const first = result.rows[0];
    const width =
      first.items.reduce((acc, item) => acc + item.width, 0) +
      10 * Math.max(0, first.items.length - 1);
    expect(width).toBeCloseTo(430, 0);
  });

  it('leaves a short trailing row unstretched at target height', () => {
    const result = layoutJustifiedRows(
      [{ id: 'solo', aspectRatio: 1 }],
      800,
      { gap: 10, targetRowHeight: 200 },
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].height).toBe(200);
    expect(result.rows[0].items[0].width).toBe(200);
  });
});
