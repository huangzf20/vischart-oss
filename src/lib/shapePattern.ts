/** Author: Mike */

import type { ChartPatternPresetId, ShapeElement } from './canvasModel';
import { isChartPatternPresetId, resolveChartPatternScale } from './chartPatterns';

/** Slate ink that stays legible on both the default light fill and dark fills. */
export const SHAPE_PATTERN_COLOR_DEFAULT = '#64748b';

export type ShapeFillPattern = {
  ink: string;
  pattern: ChartPatternPresetId;
  scale: number;
};

/**
 * Resolved pattern paint for a shape, or null when it has none.
 *
 * A fill image wins on purpose: the editor clears one when the other is set, and
 * documents written before that rule (or by the AI) could still carry both.
 */
export function shapeFillPattern(element: ShapeElement): ShapeFillPattern | null {
  if (element.fillImage || !isChartPatternPresetId(element.fillPattern)) {
    return null;
  }

  return {
    ink: element.fillPatternColor ?? SHAPE_PATTERN_COLOR_DEFAULT,
    pattern: element.fillPattern,
    scale: resolveChartPatternScale(element.fillPatternScale),
  };
}
