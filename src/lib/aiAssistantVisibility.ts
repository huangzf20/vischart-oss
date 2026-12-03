/** Author: Mike */

import { isCanvasIconSrc } from './canvasIconSvg';
import type { CanvasElement } from './canvasModel';

/**
 * Background (empty selection), shapes, and library icons / emoji have no AI
 * editing surface — hide the right-panel AI Assistant tab for those cases.
 */
export function shouldShowAiAssistantForElement(
  element: CanvasElement | null,
): boolean {
  if (!element) {
    return false;
  }
  if (element.type === 'shape') {
    return false;
  }
  if (element.type === 'image' && isCanvasIconSrc(element.src)) {
    return false;
  }
  return true;
}
