type PointerEndTarget = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/**
 * Bind window-level pointer end listeners so drag/resize stops even when
 * pointerup lands outside the capture target (e.g. stage grey area).
 * Author: Mike
 */
export function attachPointerDragEnd(
  onEnd: () => void,
  target: PointerEndTarget = globalThis as unknown as PointerEndTarget,
): () => void {
  const handleEnd = () => {
    onEnd();
  };

  target.addEventListener('pointerup', handleEnd);
  target.addEventListener('pointercancel', handleEnd);

  return () => {
    target.removeEventListener('pointerup', handleEnd);
    target.removeEventListener('pointercancel', handleEnd);
  };
}
