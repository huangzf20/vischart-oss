const POINTER_GAP = 6;
const DEFAULT_MARGIN = 8;

export type LeftAnchoredContextMenuPositionOptions = {
  menuHeight?: number;
  viewportHeight?: number;
  margin?: number;
};

export function getLeftAnchoredContextMenuPosition(
  x: number,
  y: number,
  options: LeftAnchoredContextMenuPositionOptions = {},
) {
  const margin = options.margin ?? DEFAULT_MARGIN;
  const menuHeight = options.menuHeight ?? 0;
  const viewportHeight = options.viewportHeight ?? Number.POSITIVE_INFINITY;

  const overflowsBottom =
    menuHeight > 0 && y + menuHeight > viewportHeight - margin;

  if (overflowsBottom) {
    const topIfFlipped = y - menuHeight;
    if (topIfFlipped < margin) {
      return {
        left: x - POINTER_GAP,
        top: margin,
        transform: 'translateX(-100%)',
      };
    }

    return {
      left: x - POINTER_GAP,
      top: y,
      transform: 'translate(-100%, -100%)',
    };
  }

  return {
    left: x - POINTER_GAP,
    top: y,
    transform: 'translateX(-100%)',
  };
}
