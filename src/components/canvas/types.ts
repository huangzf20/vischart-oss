import type { CanvasDocument, CanvasFrame } from '../../lib/canvasModel';
import type { ResizeHandle } from '../../lib/resizeFrame';

export type CanvasHistory = {
  future: CanvasDocument[];
  past: CanvasDocument[];
};

export type DragTarget =
  | { kind: 'element'; id: string }
  | { kind: 'artboard' };

export type DragState = {
  frame: CanvasFrame;
  handle?: ResizeHandle;
  mode: 'move' | 'resize' | 'rotate';
  /** Start positions for multi-select move. */
  moveGroup?: Array<{ id: string; x: number; y: number }>;
  startFontSize?: number;
  startPointerAngle?: number;
  startX: number;
  startY: number;
  target: DragTarget;
};
