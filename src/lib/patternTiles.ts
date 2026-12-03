/** Author: Mike */

import type { ChartPatternPresetId, ChartPatternTextureId } from './canvasModel';
import {
  CHART_PATTERN_ICON_TILE,
  CHART_PATTERN_ICON_VIEWPORT,
  chartPatternIcon,
  isChartPatternPresetId,
} from './chartPatterns';

/**
 * Geometry of one repeat unit, in tile-local units at scale 1.
 *
 * The picker swatch, the on-canvas shape fill and the PNG export all build from
 * this so a pattern cannot drift between preview and output. Strokes are drawn
 * past the tile edge on purpose: both SVG `<pattern>` and a canvas pattern tile
 * clip to the tile box, which is what makes the lines meet across repeats.
 */
export type PatternTileShape =
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'fill'; d: string; scale?: number; fillRule?: 'evenodd' }
  | { kind: 'stroke'; d: string; width: number; linecap: 'round' | 'square' }
  | {
      kind: 'strokes';
      size: number;
      strokes: readonly {
        d: string;
        width: number;
        linecap?: 'square' | 'round' | 'butt';
      }[];
    };

export type PatternTile = {
  width: number;
  height: number;
  shapes: PatternTileShape[];
};

const TEXTURE_TILES: Record<ChartPatternTextureId, PatternTile> = {
  dots: {
    width: 10,
    height: 10,
    shapes: [{ kind: 'circle', cx: 5, cy: 5, r: 1.55 }],
  },
  diagonal: {
    width: 10,
    height: 10,
    shapes: [{ kind: 'stroke', d: 'M-1 9L9 -1M1 11L11 1', width: 1.35, linecap: 'square' }],
  },
  crosshatch: {
    width: 10,
    height: 10,
    shapes: [
      {
        kind: 'stroke',
        d: 'M-1 9L9 -1M1 11L11 1M-1 1L9 11M1 -1L11 9',
        width: 1.15,
        linecap: 'square',
      },
    ],
  },
  waves: {
    width: 16,
    height: 12,
    shapes: [
      {
        kind: 'stroke',
        d: 'M0 7C2.5 3.5 5.5 3.5 8 7S13.5 10.5 16 7',
        width: 1.35,
        linecap: 'round',
      },
    ],
  },
  stars: {
    width: 14,
    height: 14,
    shapes: [
      { kind: 'fill', d: 'M7 1.6L8.2 5.1H11.9L8.95 7.3L10.1 10.8L7 8.7L3.9 10.8L5.05 7.3L2.1 5.1H5.8Z' },
    ],
  },
  diamonds: {
    width: 12,
    height: 12,
    shapes: [{ kind: 'fill', d: 'M6 1.8L10.2 6L6 10.2L1.8 6Z' }],
  },
  horizontal: {
    width: 8,
    height: 8,
    shapes: [{ kind: 'stroke', d: 'M0 4H8', width: 1.35, linecap: 'square' }],
  },
};

/** Repeat unit for a preset, or undefined when the id is unknown. */
export function patternTile(
  pattern: ChartPatternPresetId | null | undefined,
): PatternTile | undefined {
  if (!pattern || !isChartPatternPresetId(pattern)) {
    return undefined;
  }

  const icon = chartPatternIcon(pattern);
  if (icon) {
    const { draw, gap } = CHART_PATTERN_ICON_TILE;
    return {
      width: draw + gap,
      height: draw + gap,
      shapes: [
        icon.strokes?.length
          ? { kind: 'strokes', size: draw, strokes: icon.strokes }
          : {
              kind: 'fill',
              d: icon.path,
              scale: draw / CHART_PATTERN_ICON_VIEWPORT,
              ...(icon.fillRule ? { fillRule: icon.fillRule } : {}),
            },
      ],
    };
  }

  return TEXTURE_TILES[pattern as ChartPatternTextureId];
}

/** Paints one repeat unit at the context's current scale, for canvas exports. */
export function drawPatternTile(
  context: CanvasRenderingContext2D,
  tile: PatternTile,
  ink: string,
) {
  context.fillStyle = ink;
  context.strokeStyle = ink;
  for (const shape of tile.shapes) {
    if (shape.kind === 'circle') {
      context.beginPath();
      context.arc(shape.cx, shape.cy, shape.r, 0, Math.PI * 2);
      context.fill();
      continue;
    }
    if (shape.kind === 'fill') {
      context.save();
      if (shape.scale) {
        context.scale(shape.scale, shape.scale);
      }
      context.fill(new Path2D(shape.d), shape.fillRule ?? 'nonzero');
      context.restore();
      continue;
    }
    if (shape.kind === 'strokes') {
      context.save();
      context.scale(
        shape.size / CHART_PATTERN_ICON_VIEWPORT,
        shape.size / CHART_PATTERN_ICON_VIEWPORT,
      );
      context.strokeStyle = ink;
      for (const stroke of shape.strokes) {
        context.lineWidth = stroke.width;
        context.lineCap = stroke.linecap ?? 'square';
        context.stroke(new Path2D(stroke.d));
      }
      context.restore();
      continue;
    }
    context.lineWidth = shape.width;
    context.lineCap = shape.linecap;
    context.stroke(new Path2D(shape.d));
  }
}
