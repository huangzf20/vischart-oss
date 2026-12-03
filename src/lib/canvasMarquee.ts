import type { CanvasFrame } from './canvasModel';

export type MarqueeRect = {
  height: number;
  width: number;
  x: number;
  y: number;
};

export type MarqueePoint = {
  x: number;
  y: number;
};

export type MarqueeElement = CanvasFrame & {
  id: string;
};

export function normalizeMarqueeRect(
  origin: MarqueePoint,
  current: MarqueePoint,
): MarqueeRect {
  const x = Math.min(origin.x, current.x);
  const y = Math.min(origin.y, current.y);
  return {
    x,
    y,
    width: Math.abs(current.x - origin.x),
    height: Math.abs(current.y - origin.y),
  };
}

export function elementAxisAlignedBounds(frame: CanvasFrame): MarqueeRect {
  if (!frame.rotation) {
    return {
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
    };
  }

  const centerX = frame.x + frame.width / 2;
  const centerY = frame.y + frame.height / 2;
  const radians = (frame.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const halfW = frame.width / 2;
  const halfH = frame.height / 2;
  const corners = [
    { x: -halfW, y: -halfH },
    { x: halfW, y: -halfH },
    { x: halfW, y: halfH },
    { x: -halfW, y: halfH },
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const corner of corners) {
    const x = centerX + corner.x * cos - corner.y * sin;
    const y = centerY + corner.x * sin + corner.y * cos;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function rectsIntersect(a: MarqueeRect, b: MarqueeRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function hitTestMarquee(
  rect: MarqueeRect,
  elements: MarqueeElement[],
): string[] {
  return elements
    .filter((element) => rectsIntersect(rect, elementAxisAlignedBounds(element)))
    .map((element) => element.id);
}

export function resolveMarqueeSelection(options: {
  additive: boolean;
  baselineSelectedIds: string[];
  hitIds: string[];
}): string[] {
  const { additive, baselineSelectedIds, hitIds } = options;

  if (!additive) {
    return [...hitIds];
  }

  const next = [...baselineSelectedIds];
  for (const hitId of hitIds) {
    const index = next.indexOf(hitId);
    if (index >= 0) {
      next.splice(index, 1);
    } else {
      next.push(hitId);
    }
  }
  return next;
}
