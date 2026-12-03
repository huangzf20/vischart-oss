import type { CanvasFrame } from './canvasModel';

export type PageAlignment =
  | 'left'
  | 'center-horizontal'
  | 'right'
  | 'top'
  | 'center-vertical'
  | 'bottom';

export function getPageAlignmentPatch(
  element: CanvasFrame,
  page: Pick<CanvasFrame, 'width' | 'height'>,
  alignment: PageAlignment,
): Pick<CanvasFrame, 'x'> | Pick<CanvasFrame, 'y'> {
  switch (alignment) {
    case 'left':
      return { x: 0 };
    case 'center-horizontal':
      return { x: Math.round((page.width - element.width) / 2) };
    case 'right':
      return { x: page.width - element.width };
    case 'top':
      return { y: 0 };
    case 'center-vertical':
      return { y: Math.round((page.height - element.height) / 2) };
    case 'bottom':
      return { y: page.height - element.height };
  }
}
