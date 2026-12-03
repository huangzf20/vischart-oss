/**
 * Flickr-style justified row layout.
 * Author: Mike
 */

export type JustifiedLayoutItem = {
  id: string;
  /** Aspect ratio width/height (> 0). */
  aspectRatio: number;
};

export type JustifiedLayoutPlacement = {
  id: string;
  width: number;
  height: number;
};

export type JustifiedLayoutRow = {
  height: number;
  items: JustifiedLayoutPlacement[];
};

export type JustifiedLayoutResult = {
  rows: JustifiedLayoutRow[];
  totalHeight: number;
};

export function clampAspectRatio(value: number, fallback = 4 / 3): number {
  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(4, Math.max(0.35, value));
}

/**
 * Pack items into rows of roughly `targetRowHeight`, stretching each completed
 * row to exactly fill `containerWidth`. The trailing row stays at target height
 * and is left-aligned (not stretched).
 */
export function layoutJustifiedRows(
  items: JustifiedLayoutItem[],
  containerWidth: number,
  options?: { gap?: number; targetRowHeight?: number },
): JustifiedLayoutResult {
  const gap = options?.gap ?? 10;
  const targetRowHeight = options?.targetRowHeight ?? 220;
  const width = Math.max(0, containerWidth);

  if (items.length === 0 || width <= 0) {
    return { rows: [], totalHeight: 0 };
  }

  const rows: JustifiedLayoutRow[] = [];
  let current: JustifiedLayoutItem[] = [];
  let aspectSum = 0;

  const flush = (rowItems: JustifiedLayoutItem[], stretch: boolean) => {
    if (rowItems.length === 0) {
      return;
    }
    const sum = rowItems.reduce((acc, item) => acc + item.aspectRatio, 0);
    const gaps = gap * Math.max(0, rowItems.length - 1);
    const height = stretch
      ? Math.max(80, (width - gaps) / sum)
      : targetRowHeight;
    rows.push({
      height,
      items: rowItems.map((item) => ({
        id: item.id,
        width: item.aspectRatio * height,
        height,
      })),
    });
  };

  for (const item of items) {
    const next = [...current, item];
    const nextSum = aspectSum + item.aspectRatio;
    const gaps = gap * Math.max(0, next.length - 1);
    const rowWidthAtTarget = nextSum * targetRowHeight + gaps;

    current = next;
    aspectSum = nextSum;

    if (rowWidthAtTarget >= width && current.length > 0) {
      flush(current, true);
      current = [];
      aspectSum = 0;
    }
  }

  flush(current, false);

  const totalHeight =
    rows.reduce((acc, row) => acc + row.height, 0) + gap * Math.max(0, rows.length - 1);

  return { rows, totalHeight };
}
