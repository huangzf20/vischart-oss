import { describe, expect, it } from 'vitest';
import { getShapeFillPaintBounds } from './shapeFillBounds';

describe('getShapeFillPaintBounds', () => {
  it('uses local origin for path shapes drawn after translate', () => {
    expect(
      getShapeFillPaintBounds({
        shapeKind: 'triangle',
        x: 120,
        y: 80,
        width: 200,
        height: 100,
      }),
    ).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });

  it('keeps artboard coordinates for rect and circle fills', () => {
    expect(
      getShapeFillPaintBounds({
        shapeKind: 'rect',
        x: 120,
        y: 80,
        width: 200,
        height: 100,
      }),
    ).toEqual({ x: 120, y: 80, width: 200, height: 100 });

    expect(
      getShapeFillPaintBounds({
        shapeKind: 'circle',
        x: 10,
        y: 20,
        width: 40,
        height: 40,
      }),
    ).toEqual({ x: 10, y: 20, width: 40, height: 40 });
  });
});
