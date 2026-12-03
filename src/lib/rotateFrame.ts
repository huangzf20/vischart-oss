import type { CanvasFrame } from './canvasModel';

export function pointerToCanvas(
  clientX: number,
  clientY: number,
  artboardRect: DOMRect,
  zoomScale: number,
): { x: number; y: number } {
  return {
    x: (clientX - artboardRect.left) / zoomScale,
    y: (clientY - artboardRect.top) / zoomScale,
  };
}

export function frameCenter(frame: CanvasFrame): { x: number; y: number } {
  return {
    x: frame.x + frame.width / 2,
    y: frame.y + frame.height / 2,
  };
}

export function pointerAngleDeg(
  centerX: number,
  centerY: number,
  pointerX: number,
  pointerY: number,
): number {
  return (Math.atan2(pointerY - centerY, pointerX - centerX) * 180) / Math.PI;
}

export function applyRotation(
  startRotation: number,
  startPointerAngle: number,
  currentPointerAngle: number,
  snapDeg?: number,
): number {
  let rotation = startRotation + (currentPointerAngle - startPointerAngle);
  if (snapDeg) {
    rotation = Math.round(rotation / snapDeg) * snapDeg;
  }
  return Math.round(rotation);
}
