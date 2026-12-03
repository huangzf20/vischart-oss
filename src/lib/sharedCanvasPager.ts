/**
 * Pure helpers for the public shared-canvas page pager.
 * Author: Mike
 */

export const SHARE_CHROME_IDLE_MS = 5000;

export function clampSharePageIndex(index: number, pageCount: number): number {
  return Math.min(Math.max(0, index), Math.max(0, pageCount - 1));
}

export function shouldShowSharePager(pageCount: number): boolean {
  return pageCount > 1;
}
