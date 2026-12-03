import type { ImageCrop } from './imageStyle';

export type CropRect = {
  height: number;
  width: number;
  x: number;
  y: number;
};

export type CropHandle = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

export const CROP_MIN_SIZE = 24;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Rect of the whole source image in artboard coordinates, positioned so the
 * currently visible crop still lines up with the element frame.
 */
export function cropImageRect(frame: CropRect, crop: ImageCrop): CropRect {
  const width = frame.width / Math.max(crop.width, 0.0001);
  const height = frame.height / Math.max(crop.height, 0.0001);
  return {
    x: frame.x - crop.x * width,
    y: frame.y - crop.y * height,
    width,
    height,
  };
}

/** Move the crop rect by a pointer delta, kept inside the image. */
export function moveCropRect(
  rect: CropRect,
  imageRect: CropRect,
  delta: { x: number; y: number },
): CropRect {
  return {
    ...rect,
    x: clamp(rect.x + delta.x, imageRect.x, imageRect.x + imageRect.width - rect.width),
    y: clamp(rect.y + delta.y, imageRect.y, imageRect.y + imageRect.height - rect.height),
  };
}

/** Drag one corner of the crop rect; the opposite corner stays anchored. */
export function resizeCropRect(
  rect: CropRect,
  imageRect: CropRect,
  handle: CropHandle,
  pointer: { x: number; y: number },
  minSize = CROP_MIN_SIZE,
): CropRect {
  const imageLeft = imageRect.x;
  const imageTop = imageRect.y;
  const imageRight = imageRect.x + imageRect.width;
  const imageBottom = imageRect.y + imageRect.height;
  const anchorX = handle === 'top-left' || handle === 'bottom-left' ? rect.x + rect.width : rect.x;
  const anchorY = handle === 'top-left' || handle === 'top-right' ? rect.y + rect.height : rect.y;
  const movesLeft = handle === 'top-left' || handle === 'bottom-left';
  const movesTop = handle === 'top-left' || handle === 'top-right';

  const nextX = movesLeft
    ? clamp(pointer.x, imageLeft, anchorX - minSize)
    : clamp(pointer.x, anchorX + minSize, imageRight);
  const nextY = movesTop
    ? clamp(pointer.y, imageTop, anchorY - minSize)
    : clamp(pointer.y, anchorY + minSize, imageBottom);

  return {
    x: Math.min(anchorX, nextX),
    y: Math.min(anchorY, nextY),
    width: Math.abs(anchorX - nextX),
    height: Math.abs(anchorY - nextY),
  };
}

/** Rotate a vector by `degrees` (screen coordinates, clockwise positive). */
export function rotateVector(
  vector: { x: number; y: number },
  degrees: number,
): { x: number; y: number } {
  if (degrees === 0) {
    return vector;
  }
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: vector.x * cos - vector.y * sin,
    y: vector.x * sin + vector.y * cos,
  };
}

/**
 * Cropping is computed in unrotated space, while CSS rotates an element around
 * its own center. Re-anchor the committed frame so a rotated image stays where
 * the crop window was drawn.
 */
export function alignRotatedCropFrame(
  frame: CropRect,
  center: { x: number; y: number },
  rotation: number,
): CropRect {
  if (rotation === 0) {
    return frame;
  }
  const offset = rotateVector(
    {
      x: frame.x + frame.width / 2 - center.x,
      y: frame.y + frame.height / 2 - center.y,
    },
    rotation,
  );
  return {
    ...frame,
    x: center.x + offset.x - frame.width / 2,
    y: center.y + offset.y - frame.height / 2,
  };
}

/**
 * Commit a crop rect: the rect becomes the element frame (so cropping never
 * rescales the image) and the crop is stored normalized to the source image.
 */
export function commitCropRect(
  rect: CropRect,
  imageRect: CropRect,
): { crop: ImageCrop; frame: CropRect } {
  return {
    crop: {
      x: clamp((rect.x - imageRect.x) / imageRect.width, 0, 1),
      y: clamp((rect.y - imageRect.y) / imageRect.height, 0, 1),
      width: clamp(rect.width / imageRect.width, 0.01, 1),
      height: clamp(rect.height / imageRect.height, 0.01, 1),
    },
    frame: rect,
  };
}
