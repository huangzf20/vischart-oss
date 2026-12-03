import type { TextElement } from './canvasModel';
import { buildCanvasContextFont, CANVAS_BODY_FONT_FAMILY } from './fonts';
import { getFallbackSolidColor } from './gradientPaint';
import { drawCenteredGlyphDecorationLines } from './textDecoration';
import { resolveTextLetterSpacing } from './textMeasure';

const MIN_THETA = 0.12;
const MAX_THETA = Math.PI * 1.96;

export type CurvedTextLayout = {
  path: string;
  width: number;
  height: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  /** Circle center inside the element bbox (top-left origin). */
  centerX: number;
  centerY: number;
  bulgeUp: boolean;
};

export function measureCurvedTextLineWidth(element: TextElement): number {
  if (typeof document === 'undefined') {
    return Math.max(element.width, element.fontSize);
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    return Math.max(element.width, element.fontSize);
  }

  applyTextFont(context, element);
  const measured = context.measureText(element.content || ' ').width;
  return Math.max(measured, element.fontSize);
}

function applyTextFont(context: CanvasRenderingContext2D, element: TextElement) {
  context.font = buildCanvasContextFont(element);
  context.letterSpacing = resolveTextLetterSpacing(element.letterSpacing);
}

/**
 * Arc length comes from measured text width (not the element frame), so auto-resizing
 * the hit box to fit the curve does not feed back into a growing path.
 */
export function computeCurvedTextLayout(
  element: TextElement,
  curveAmount: number,
): CurvedTextLayout {
  const arcLength = measureCurvedTextLineWidth(element);
  const bulgeUp = curveAmount > 0;
  const theta = Math.min(
    MAX_THETA,
    Math.max(MIN_THETA, (Math.abs(curveAmount) / 100) * Math.PI * 2),
  );
  const radius = Math.max(1, arcLength) / theta;

  const apexAngle = bulgeUp ? -Math.PI / 2 : Math.PI / 2;
  const startAngle = bulgeUp ? apexAngle - theta / 2 : apexAngle + theta / 2;
  const endAngle = bulgeUp ? apexAngle + theta / 2 : apexAngle - theta / 2;
  const sweep = bulgeUp ? 1 : 0;
  const largeArc = theta > Math.PI ? 1 : 0;

  const pointAt = (angle: number) => ({
    x: radius * Math.cos(angle),
    y: radius * Math.sin(angle),
  });

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const steps = 64;
  for (let i = 0; i <= steps; i += 1) {
    const angle = startAngle + ((endAngle - startAngle) * i) / steps;
    const point = pointAt(angle);
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }

  const pad = element.fontSize * 0.85;
  minX -= pad;
  maxX += pad;
  minY -= pad;
  maxY += pad;

  const width = Math.max(1, Math.ceil(maxX - minX));
  const height = Math.max(1, Math.ceil(maxY - minY));
  const start = pointAt(startAngle);
  const end = pointAt(endAngle);

  const path = `M ${(start.x - minX).toFixed(2)} ${(start.y - minY).toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArc} ${sweep} ${(end.x - minX).toFixed(2)} ${(end.y - minY).toFixed(2)}`;

  return {
    path,
    width,
    height,
    radius,
    startAngle,
    endAngle,
    centerX: -minX,
    centerY: -minY,
    bulgeUp,
  };
}

/**
 * Draws curved text into a canvas 2d context. Coordinates are absolute
 * (element.x / element.y = top-left of the curved text bbox).
 */
export function drawCurvedTextElement(
  context: CanvasRenderingContext2D,
  element: TextElement,
) {
  const curveAmount = element.curveAmount ?? 0;
  if (curveAmount === 0) {
    return;
  }

  const layout = computeCurvedTextLayout(element, curveAmount);
  applyTextFont(context, element);
  context.fillStyle = getFallbackSolidColor(element.color);
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';

  const characters = Array.from(element.content);
  if (characters.length === 0) {
    return;
  }

  const charWidths = characters.map((char) => context.measureText(char).width);
  const textWidth = charWidths.reduce((sum, width) => sum + width, 0);
  const pathLength = layout.radius * Math.abs(layout.endAngle - layout.startAngle);
  let distance = Math.max(0, (pathLength - textWidth) / 2);
  const angleSpan = layout.endAngle - layout.startAngle;
  // Rotate glyphs so they sit upright on the path (baseline along tangent).
  const glyphTilt = layout.bulgeUp ? Math.PI / 2 : -Math.PI / 2;

  for (let index = 0; index < characters.length; index += 1) {
    const char = characters[index] ?? '';
    const charWidth = charWidths[index] ?? 0;
    const mid = distance + charWidth / 2;
    const t = pathLength > 0 ? mid / pathLength : 0;
    const angle = layout.startAngle + t * angleSpan;
    const x = element.x + layout.centerX + layout.radius * Math.cos(angle);
    const y = element.y + layout.centerY + layout.radius * Math.sin(angle);

    context.save();
    context.translate(x, y);
    context.rotate(angle + glyphTilt);
    context.fillText(char, 0, 0);
    if (element.underline || element.strikethrough) {
      drawCenteredGlyphDecorationLines(context, {
        width: charWidth,
        fontSize: element.fontSize,
        color: getFallbackSolidColor(element.color),
        underline: element.underline,
        strikethrough: element.strikethrough,
      });
    }
    context.restore();

    distance += charWidth;
  }
}
