/** Author: Mike */

import type { ChartPatternPresetId } from '../../lib/canvasModel';
import { CHART_PATTERN_ICON_VIEWPORT } from '../../lib/chartPatterns';
import { patternTile, type PatternTileShape } from '../../lib/patternTiles';

type PatternTileDefProps = {
  id: string;
  ink: string;
  pattern: ChartPatternPresetId | null | undefined;
  /** Repeat size relative to the base tile. */
  scale?: number;
};

function tileShape(shape: PatternTileShape, index: number, ink: string) {
  if (shape.kind === 'circle') {
    return <circle cx={shape.cx} cy={shape.cy} fill={ink} key={index} r={shape.r} />;
  }
  if (shape.kind === 'fill') {
    return (
      <path
        d={shape.d}
        fill={ink}
        fillRule={shape.fillRule}
        key={index}
        transform={shape.scale ? `scale(${shape.scale})` : undefined}
      />
    );
  }
  if (shape.kind === 'strokes') {
    return (
      <svg
        fill="none"
        height={shape.size}
        key={index}
        viewBox={`0 0 ${CHART_PATTERN_ICON_VIEWPORT} ${CHART_PATTERN_ICON_VIEWPORT}`}
        width={shape.size}
      >
        {shape.strokes.map((stroke, strokeIndex) => (
          <path
            d={stroke.d}
            key={strokeIndex}
            stroke={ink}
            strokeLinecap={stroke.linecap ?? 'square'}
            strokeWidth={stroke.width}
          />
        ))}
      </svg>
    );
  }
  return (
    <path
      d={shape.d}
      fill="none"
      key={index}
      stroke={ink}
      strokeLinecap={shape.linecap}
      strokeWidth={shape.width}
    />
  );
}

/**
 * `<pattern>` paint server for a preset, shared by the pattern picker swatches and
 * shape fills so a preview always matches what lands on the canvas.
 */
export function PatternTileDef({ id, ink, pattern, scale = 1 }: PatternTileDefProps) {
  const tile = patternTile(pattern);
  if (!tile) {
    return null;
  }

  return (
    <pattern
      height={tile.height * scale}
      id={id}
      patternUnits="userSpaceOnUse"
      width={tile.width * scale}
    >
      <g transform={scale === 1 ? undefined : `scale(${scale})`}>
        {tile.shapes.map((shape, index) => tileShape(shape, index, ink))}
      </g>
    </pattern>
  );
}
