import { pointerToCanvas } from './rotateFrame';

export type Size = {
  height: number;
  width: number;
};

export type Point = {
  x: number;
  y: number;
};

type RectLike = {
  height: number;
  left: number;
  top: number;
  width: number;
};

/** Visible stage center → artboard (canvas) coordinates. */
export function viewportCenterToCanvas(
  stageRect: RectLike,
  artboardRect: RectLike,
  zoomScale: number,
): Point {
  return pointerToCanvas(
    stageRect.left + stageRect.width / 2,
    stageRect.top + stageRect.height / 2,
    artboardRect as DOMRect,
    zoomScale,
  );
}

/**
 * Top-left for an element centered on `center`, plus cascade `offset`.
 * Clamped so the frame stays inside the artboard when possible.
 */
export function insertFrameAtCenter(
  size: Size,
  center: Point,
  offset: number,
  artboard: Size,
): Point {
  let x = Math.round(center.x - size.width / 2 + offset);
  let y = Math.round(center.y - size.height / 2 + offset);

  const maxX = Math.max(0, artboard.width - size.width);
  const maxY = Math.max(0, artboard.height - size.height);
  x = Math.min(Math.max(0, x), maxX);
  y = Math.min(Math.max(0, y), maxY);

  return { x, y };
}

/** Fallback when stage/artboard DOM is unavailable: artboard center. */
export function artboardCenter(artboard: Size): Point {
  return {
    x: artboard.width / 2,
    y: artboard.height / 2,
  };
}
