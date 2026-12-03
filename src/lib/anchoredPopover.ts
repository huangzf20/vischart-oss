export type AnchorRect = {
  bottom: number;
  left: number;
  right: number;
  top: number;
};

export type PopoverSize = {
  height: number;
  width: number;
};

export type ViewportSize = {
  height: number;
  width: number;
};

export type AnchoredPopoverInput = {
  align?: 'end' | 'start';
  anchor: AnchorRect;
  gap?: number;
  margin?: number;
  minTop?: number;
  popover: PopoverSize;
  viewport: ViewportSize;
};

/**
 * Places a floating panel under its trigger, flipping above and clamping to the
 * viewport when the preferred placement would overflow.
 */
export function computeAnchoredPopoverPosition({
  align = 'start',
  anchor,
  gap = 6,
  margin = 12,
  minTop = 48,
  popover,
  viewport,
}: AnchoredPopoverInput): { left: number; top: number } {
  let left = align === 'end' ? anchor.right - popover.width : anchor.left;
  if (left + popover.width > viewport.width - margin) {
    left = anchor.right - popover.width;
  }
  if (left + popover.width > viewport.width - margin) {
    left = viewport.width - popover.width - margin;
  }
  left = Math.max(margin, left);

  let top = anchor.bottom + gap;
  if (top + popover.height > viewport.height - margin) {
    top = anchor.top - popover.height - gap;
  }
  top = Math.max(minTop, top);

  return { left, top };
}

export function readViewportSize(): ViewportSize {
  return {
    height: window.visualViewport?.height ?? globalThis.document.documentElement.clientHeight,
    width: window.visualViewport?.width ?? globalThis.document.documentElement.clientWidth,
  };
}
