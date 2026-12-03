/**
 * Author: Mike
 */

/**
 * CSS `text-decoration` value for canvas text elements.
 * Returns undefined when no decoration is active (omit the style).
 */
export function resolveTextDecoration(
  underline?: boolean,
  strikethrough?: boolean,
): string | undefined {
  const parts: string[] = [];
  if (underline) {
    parts.push('underline');
  }
  if (strikethrough) {
    parts.push('line-through');
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

type DrawTextDecorationLineOptions = {
  /** Left edge of the decorated text run. */
  left: number;
  /** Top of the text line (`textBaseline: 'top'`). */
  top: number;
  width: number;
  fontSize: number;
  color: string;
  underline?: boolean;
  strikethrough?: boolean;
};

/**
 * Draws underline / strikethrough for a straight text line in canvas 2d.
 * Assumes the text was drawn with `textBaseline: 'top'`.
 */
export function drawStraightTextDecorationLines(
  context: CanvasRenderingContext2D,
  {
    left,
    top,
    width,
    fontSize,
    color,
    underline,
    strikethrough,
  }: DrawTextDecorationLineOptions,
) {
  if (!underline && !strikethrough) {
    return;
  }
  if (width <= 0) {
    return;
  }

  const thickness = Math.max(1, fontSize * 0.06);
  context.save();
  context.strokeStyle = color;
  context.lineWidth = thickness;
  context.lineCap = 'butt';

  if (underline) {
    const y = top + fontSize * 0.92;
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(left + width, y);
    context.stroke();
  }

  if (strikethrough) {
    const y = top + fontSize * 0.55;
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(left + width, y);
    context.stroke();
  }

  context.restore();
}

type DrawCharDecorationOptions = {
  /** Character advance width. */
  width: number;
  fontSize: number;
  color: string;
  underline?: boolean;
  strikethrough?: boolean;
};

/**
 * Draws underline / strikethrough for a single glyph in local coords
 * where the glyph was drawn at (0, 0) with `textBaseline: 'alphabetic'`
 * and `textAlign: 'center'`.
 */
export function drawCenteredGlyphDecorationLines(
  context: CanvasRenderingContext2D,
  { width, fontSize, color, underline, strikethrough }: DrawCharDecorationOptions,
) {
  if (!underline && !strikethrough) {
    return;
  }
  if (width <= 0) {
    return;
  }

  const thickness = Math.max(1, fontSize * 0.06);
  const half = width / 2;
  context.save();
  context.strokeStyle = color;
  context.lineWidth = thickness;
  context.lineCap = 'butt';

  if (underline) {
    const y = fontSize * 0.12;
    context.beginPath();
    context.moveTo(-half, y);
    context.lineTo(half, y);
    context.stroke();
  }

  if (strikethrough) {
    const y = -fontSize * 0.28;
    context.beginPath();
    context.moveTo(-half, y);
    context.lineTo(half, y);
    context.stroke();
  }

  context.restore();
}
