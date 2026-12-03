import type { ShapeElement, ShapeKind, TextElement } from './canvasModel';
import { resolveTextLineHeightPx, wrapTextLines } from './textMeasure';

/** Author: Mike */

export type ShapeContentBox = {
  height: number;
  width: number;
  /** Local offset from the shape's top-left corner. */
  x: number;
  y: number;
};

const RECT_PADDING = 10;

/**
 * Fractional content boxes per shape kind. A plain padded bounding box would push
 * text past the slanted edges of triangles and the lobes of cloud / speech shapes,
 * so each kind gets a rectangle that fits comfortably inside its outline.
 */
const FRACTIONAL_CONTENT_BOXES: Partial<
  Record<ShapeKind, { height: number; width: number; x: number; y: number }>
> = {
  arch: { x: 0.15, y: 0.34, width: 0.7, height: 0.56 },
  arrowDouble: { x: 0.26, y: 0.32, width: 0.48, height: 0.36 },
  blockArrow: { x: 0.04, y: 0.3, width: 0.56, height: 0.4 },
  bookmark: { x: 0.1, y: 0.1, width: 0.8, height: 0.66 },
  burst8: { x: 0.28, y: 0.3, width: 0.44, height: 0.4 },
  burst12: { x: 0.22, y: 0.24, width: 0.56, height: 0.52 },
  chevron: { x: 0.22, y: 0.28, width: 0.55, height: 0.44 },
  cloud: { x: 0.14, y: 0.2, width: 0.72, height: 0.62 },
  cross: { x: 0.06, y: 0.36, width: 0.88, height: 0.28 },
  diamond: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
  heart: { x: 0.22, y: 0.26, width: 0.56, height: 0.36 },
  hexagon: { x: 0.24, y: 0.12, width: 0.52, height: 0.76 },
  parallelogram: { x: 0.3, y: 0.12, width: 0.4, height: 0.76 },
  pentagon: { x: 0.2, y: 0.36, width: 0.6, height: 0.5 },
  quarterCircle: { x: 0.08, y: 0.42, width: 0.66, height: 0.48 },
  rightTriangle: { x: 0.08, y: 0.52, width: 0.5, height: 0.4 },
  scallop: { x: 0.2, y: 0.22, width: 0.6, height: 0.56 },
  semicircle: { x: 0.14, y: 0.38, width: 0.72, height: 0.52 },
  speechOval: { x: 0.14, y: 0.14, width: 0.72, height: 0.52 },
  star: { x: 0.36, y: 0.34, width: 0.28, height: 0.24 },
  star4: { x: 0.3, y: 0.3, width: 0.4, height: 0.4 },
  trapezoid: { x: 0.28, y: 0.12, width: 0.44, height: 0.76 },
  triangle: { x: 0.22, y: 0.48, width: 0.56, height: 0.44 },
  triangleDown: { x: 0.22, y: 0.08, width: 0.56, height: 0.44 },
};

/**
 * Circles are drawn from `min(width, height)`, so their text box follows the drawn
 * diameter rather than the frame. 0.68 sits just inside the inscribed square (0.707).
 */
const CIRCLE_TEXT_RADIUS_RATIO = 0.68;

/** Speech bubbles keep their tail clear by ending the body above the frame bottom. */
const SPEECH_RECT_BODY_RATIO = 0.76;

export function shapeTextContentBox(shape: ShapeElement): ShapeContentBox {
  if (shape.shapeKind === 'circle') {
    const half = (Math.min(shape.width, shape.height) / 2) * CIRCLE_TEXT_RADIUS_RATIO;
    return {
      x: shape.width / 2 - half,
      y: shape.height / 2 - half,
      width: Math.max(1, half * 2),
      height: Math.max(1, half * 2),
    };
  }

  const fractions = FRACTIONAL_CONTENT_BOXES[shape.shapeKind];
  if (fractions) {
    return {
      x: shape.width * fractions.x,
      y: shape.height * fractions.y,
      width: Math.max(1, shape.width * fractions.width),
      height: Math.max(1, shape.height * fractions.height),
    };
  }

  const bodyHeight =
    shape.shapeKind === 'speechRect'
      ? shape.height * SPEECH_RECT_BODY_RATIO
      : shape.height;
  const padding = RECT_PADDING + (shape.strokeWidth ?? 0) / 2;

  return {
    x: padding,
    y: padding,
    width: Math.max(1, shape.width - padding * 2),
    height: Math.max(1, bodyHeight - padding * 2),
  };
}

/**
 * Build a throwaway `TextElement` covering the shape's content box so shape text
 * reuses the regular text layout, drawing and font pipelines instead of a parallel
 * implementation. Vertical alignment is applied by the caller, which knows how the
 * wrapped text measures in its own rendering engine.
 */
export function shapeTextAsTextElement(shape: ShapeElement): TextElement | null {
  const text = shape.text;
  if (!text || text.content.trim().length === 0) {
    return null;
  }

  const box = shapeTextContentBox(shape);

  return {
    id: `${shape.id}__text`,
    type: 'text',
    name: shape.name,
    x: shape.x + box.x,
    y: shape.y + box.y,
    width: box.width,
    height: box.height,
    rotation: 0,
    align: text.align,
    color: text.color,
    content: text.content,
    fontFamily: text.fontFamily,
    fontSize: text.fontSize,
    fontWeight: text.fontWeight,
    lineHeight: text.lineHeight,
  };
}

export function shapeTextVerticalOffset(
  verticalAlign: NonNullable<ShapeElement['text']>['verticalAlign'],
  boxHeight: number,
  textHeight: number,
): number {
  if (verticalAlign === 'top') {
    return 0;
  }

  const free = Math.max(0, boxHeight - textHeight);
  return verticalAlign === 'middle' ? free / 2 : free;
}

/** Wrapped height using the caller's own text measurement, so it matches what gets drawn. */
export function measureShapeTextHeight(
  text: TextElement,
  measureWidth: (value: string) => number,
): number {
  const lineHeightPx = resolveTextLineHeightPx(text.fontSize, text.lineHeight);
  return wrapTextLines(text.content, text.width, measureWidth).length * lineHeightPx;
}
