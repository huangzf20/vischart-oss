/**
 * Shared artboard frame checks for AI drafts and compile.
 * Author: Mike
 */

export function describeFramesOutsideArtboard(
  elements: readonly { id: string; x: number; y: number; width: number; height: number }[],
  artboard: { width: number; height: number },
): string[] {
  const offenders: string[] = [];
  for (const element of elements) {
    if (
      element.x < 0 ||
      element.y < 0 ||
      element.x + element.width > artboard.width ||
      element.y + element.height > artboard.height
    ) {
      offenders.push(
        `${element.id} (x ${element.x}–${element.x + element.width}, y ${element.y}–${
          element.y + element.height
        })`,
      );
    }
  }
  return offenders;
}
