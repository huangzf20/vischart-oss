import type { ShapeElement } from './canvasModel';
import { isPathShape } from './canvasShapes';

type ShapeFillBoundsInput = Pick<ShapeElement, 'shapeKind' | 'x' | 'y' | 'width' | 'height'>;

/**
 * Path shapes are filled after `translate(x, y)` with local path coords.
 * Gradient paints must use the same local origin or Canvas will double-offset them.
 */
export function getShapeFillPaintBounds(element: ShapeFillBoundsInput) {
  if (isPathShape(element.shapeKind)) {
    return { x: 0, y: 0, width: element.width, height: element.height };
  }

  return {
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
  };
}
