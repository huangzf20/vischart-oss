/**
 * Walk ancestors to find the nearest element that can scroll vertically.
 * Author: Mike
 */
export function getScrollParent(node: Element | null): Element | null {
  let current = node?.parentElement ?? null;

  while (current) {
    const style = window.getComputedStyle(current);
    const overflowY = style.overflowY;
    const canScrollY =
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      current.scrollHeight > current.clientHeight;

    if (canScrollY) {
      return current;
    }

    current = current.parentElement;
  }

  return null;
}

export function hasMorePages(page: number, totalPages: number): boolean {
  return page < totalPages;
}

export function hasMoreItems(loadedCount: number, total: number): boolean {
  return loadedCount < total;
}
