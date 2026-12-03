import type { CanvasFrame } from './canvasModel';

export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export const RESIZE_HANDLES: ResizeHandle[] = [
  'nw',
  'n',
  'ne',
  'e',
  'se',
  's',
  'sw',
  'w',
];

export function applyResize(
  frame: CanvasFrame,
  handle: ResizeHandle,
  deltaX: number,
  deltaY: number,
  minWidth = 40,
  minHeight = 40,
): CanvasFrame {
  let { x, y, width, height } = frame;

  if (handle.includes('e')) {
    width = Math.max(minWidth, width + deltaX);
  }
  if (handle.includes('w')) {
    const nextWidth = Math.max(minWidth, width - deltaX);
    x += width - nextWidth;
    width = nextWidth;
  }
  if (handle.includes('s')) {
    height = Math.max(minHeight, height + deltaY);
  }
  if (handle.includes('n')) {
    const nextHeight = Math.max(minHeight, height - deltaY);
    y += height - nextHeight;
    height = nextHeight;
  }

  return {
    ...frame,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/** Keep a frame fully inside the artboard. Width/height shrink if the board is smaller than the min. */
export function clampFrameToArtboard(
  frame: CanvasFrame,
  artboard: { height: number; width: number },
  minWidth = 40,
  minHeight = 40,
): CanvasFrame {
  const width = Math.min(Math.max(minWidth, frame.width), artboard.width);
  const height = Math.min(Math.max(minHeight, frame.height), artboard.height);
  const x = Math.min(Math.max(0, frame.x), Math.max(0, artboard.width - width));
  const y = Math.min(Math.max(0, frame.y), Math.max(0, artboard.height - height));
  return {
    ...frame,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

export function resizeHandleCursor(handle: ResizeHandle): string {
  const map: Record<ResizeHandle, string> = {
    n: 'ns-resize',
    ne: 'nesw-resize',
    e: 'ew-resize',
    se: 'nwse-resize',
    s: 'ns-resize',
    sw: 'nesw-resize',
    w: 'ew-resize',
    nw: 'nwse-resize',
  };
  return map[handle];
}
