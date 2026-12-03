import { describe, expect, it } from 'vitest';

import type { ShapeElement } from './canvasModel';
import {
  CHART_PATTERN_PRESET_IDS,
  CHART_PATTERN_SCALE_MAX,
  CHART_PATTERN_SCALE_MIN,
} from './chartPatterns';
import { patternTile } from './patternTiles';
import { SHAPE_PATTERN_COLOR_DEFAULT, shapeFillPattern } from './shapePattern';

/** Author: Mike */

function shape(patch: Partial<ShapeElement> = {}): ShapeElement {
  return {
    id: 'shape-1',
    type: 'shape',
    shapeKind: 'rect',
    name: 'Rectangle',
    x: 10,
    y: 20,
    width: 200,
    height: 120,
    rotation: 0,
    fill: '#dbe7ff',
    ...patch,
  };
}

describe('shape fill pattern', () => {
  it('has tile geometry for every preset the picker offers', () => {
    for (const id of CHART_PATTERN_PRESET_IDS) {
      const tile = patternTile(id);
      expect(tile, id).toBeTruthy();
      expect(tile!.width, id).toBeGreaterThan(0);
      expect(tile!.height, id).toBeGreaterThan(0);
      expect(tile!.shapes.length, id).toBeGreaterThan(0);
    }
  });

  it('is absent until a pattern is picked', () => {
    expect(shapeFillPattern(shape())).toBeNull();
    expect(shapeFillPattern(shape({ fillPattern: null }))).toBeNull();
  });

  it('falls back to the default ink and an unscaled tile', () => {
    expect(shapeFillPattern(shape({ fillPattern: 'dots' }))).toEqual({
      ink: SHAPE_PATTERN_COLOR_DEFAULT,
      pattern: 'dots',
      scale: 1,
    });
  });

  it('keeps the picked ink and size', () => {
    expect(
      shapeFillPattern(
        shape({ fillPattern: 'heart', fillPatternColor: '#ff0000', fillPatternScale: 2.5 }),
      ),
    ).toEqual({ ink: '#ff0000', pattern: 'heart', scale: 2.5 });
  });

  it('clamps the size to the slider range', () => {
    expect(shapeFillPattern(shape({ fillPattern: 'dots', fillPatternScale: 99 }))?.scale).toBe(
      CHART_PATTERN_SCALE_MAX,
    );
    expect(shapeFillPattern(shape({ fillPattern: 'dots', fillPatternScale: 0 }))?.scale).toBe(
      CHART_PATTERN_SCALE_MIN,
    );
  });

  it('yields to a fill image, which paints the same area', () => {
    expect(
      shapeFillPattern(
        shape({ fillPattern: 'dots', fillImage: { src: 'asset:1', fit: 'cover' } }),
      ),
    ).toBeNull();
  });

  it('ignores a pattern id that is no longer known', () => {
    expect(
      shapeFillPattern(shape({ fillPattern: 'retired-pattern' as never })),
    ).toBeNull();
  });
});
