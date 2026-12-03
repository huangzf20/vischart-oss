export type SnapFrame = {
  height: number;
  width: number;
  x: number;
  y: number;
};

export type AlignmentGuide = {
  end: number;
  orientation: 'horizontal' | 'vertical';
  position: number;
  start: number;
};

export type SnapMoveResult = {
  guides: AlignmentGuide[];
  x: number;
  y: number;
};

export const DEFAULT_SNAP_THRESHOLD = 6;

type AxisTarget = {
  extentEnd: number;
  extentStart: number;
  value: number;
};

type AxisCandidate = {
  delta: number;
  guide: AlignmentGuide;
};

export function boundsOfFrames(frames: SnapFrame[]): SnapFrame {
  if (frames.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const frame of frames) {
    minX = Math.min(minX, frame.x);
    minY = Math.min(minY, frame.y);
    maxX = Math.max(maxX, frame.x + frame.width);
    maxY = Math.max(maxY, frame.y + frame.height);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function collectVerticalTargets(
  others: SnapFrame[],
  artboard: Pick<SnapFrame, 'width' | 'height'>,
): AxisTarget[] {
  const targets: AxisTarget[] = [
    { value: 0, extentStart: 0, extentEnd: artboard.height },
    { value: artboard.width / 2, extentStart: 0, extentEnd: artboard.height },
    { value: artboard.width, extentStart: 0, extentEnd: artboard.height },
  ];

  for (const frame of others) {
    targets.push(
      { value: frame.x, extentStart: frame.y, extentEnd: frame.y + frame.height },
      {
        value: frame.x + frame.width / 2,
        extentStart: frame.y,
        extentEnd: frame.y + frame.height,
      },
      {
        value: frame.x + frame.width,
        extentStart: frame.y,
        extentEnd: frame.y + frame.height,
      },
    );
  }

  return targets;
}

function collectHorizontalTargets(
  others: SnapFrame[],
  artboard: Pick<SnapFrame, 'width' | 'height'>,
): AxisTarget[] {
  const targets: AxisTarget[] = [
    { value: 0, extentStart: 0, extentEnd: artboard.width },
    { value: artboard.height / 2, extentStart: 0, extentEnd: artboard.width },
    { value: artboard.height, extentStart: 0, extentEnd: artboard.width },
  ];

  for (const frame of others) {
    targets.push(
      { value: frame.y, extentStart: frame.x, extentEnd: frame.x + frame.width },
      {
        value: frame.y + frame.height / 2,
        extentStart: frame.x,
        extentEnd: frame.x + frame.width,
      },
      {
        value: frame.y + frame.height,
        extentStart: frame.x,
        extentEnd: frame.x + frame.width,
      },
    );
  }

  return targets;
}

function pickClosestCandidate(candidates: AxisCandidate[]): AxisCandidate | null {
  if (candidates.length === 0) {
    return null;
  }

  let best = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (Math.abs(candidate.delta) < Math.abs(best.delta)) {
      best = candidate;
    }
  }
  return best;
}

function findVerticalSnap(
  moving: SnapFrame,
  targets: AxisTarget[],
  threshold: number,
): AxisCandidate | null {
  const edges = [
    { value: moving.x, toX: (target: number) => target },
    { value: moving.x + moving.width / 2, toX: (target: number) => target - moving.width / 2 },
    { value: moving.x + moving.width, toX: (target: number) => target - moving.width },
  ];

  const candidates: AxisCandidate[] = [];

  for (const edge of edges) {
    for (const target of targets) {
      const nextX = edge.toX(target.value);
      const delta = nextX - moving.x;
      if (Math.abs(delta) > threshold) {
        continue;
      }

      candidates.push({
        delta,
        guide: {
          orientation: 'vertical',
          position: target.value,
          start: Math.min(moving.y, target.extentStart),
          end: Math.max(moving.y + moving.height, target.extentEnd),
        },
      });
    }
  }

  return pickClosestCandidate(candidates);
}

function findHorizontalSnap(
  moving: SnapFrame,
  targets: AxisTarget[],
  threshold: number,
): AxisCandidate | null {
  const edges = [
    { value: moving.y, toY: (target: number) => target },
    { value: moving.y + moving.height / 2, toY: (target: number) => target - moving.height / 2 },
    { value: moving.y + moving.height, toY: (target: number) => target - moving.height },
  ];

  const candidates: AxisCandidate[] = [];

  for (const edge of edges) {
    for (const target of targets) {
      const nextY = edge.toY(target.value);
      const delta = nextY - moving.y;
      if (Math.abs(delta) > threshold) {
        continue;
      }

      candidates.push({
        delta,
        guide: {
          orientation: 'horizontal',
          position: target.value,
          start: Math.min(moving.x, target.extentStart),
          end: Math.max(moving.x + moving.width, target.extentEnd),
        },
      });
    }
  }

  return pickClosestCandidate(candidates);
}

export function snapMoveFrame(
  moving: SnapFrame,
  others: SnapFrame[],
  artboard: Pick<SnapFrame, 'width' | 'height'>,
  threshold = DEFAULT_SNAP_THRESHOLD,
): SnapMoveResult {
  const vertical = findVerticalSnap(moving, collectVerticalTargets(others, artboard), threshold);
  const horizontal = findHorizontalSnap(
    moving,
    collectHorizontalTargets(others, artboard),
    threshold,
  );

  const x = vertical ? Math.round(moving.x + vertical.delta) : Math.round(moving.x);
  const y = horizontal ? Math.round(moving.y + horizontal.delta) : Math.round(moving.y);

  const guides: AlignmentGuide[] = [];
  if (vertical) {
    guides.push({
      ...vertical.guide,
      start: Math.min(y, vertical.guide.start),
      end: Math.max(y + moving.height, vertical.guide.end),
    });
  }
  if (horizontal) {
    guides.push({
      ...horizontal.guide,
      start: Math.min(x, horizontal.guide.start),
      end: Math.max(x + moving.width, horizontal.guide.end),
    });
  }

  return { x, y, guides };
}
