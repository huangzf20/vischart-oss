import { useEffect, type RefObject } from 'react';
import { getScrollParent } from '../../lib/scrollParent';

type UseLoadMoreOnScrollOptions = {
  enabled: boolean;
  onLoadMore: () => void;
  /** Re-bind observer when this changes (e.g. list length). */
  observeKey?: string | number;
  rootMargin?: string;
  sentinelRef: RefObject<Element | null>;
};

/**
 * Observe a bottom sentinel and call onLoadMore when it enters the nearest
 * scrollable ancestor (or the viewport when none exists).
 * Author: Mike
 */
export function useLoadMoreOnScroll({
  enabled,
  onLoadMore,
  observeKey = 0,
  rootMargin = '120px 0px',
  sentinelRef,
}: UseLoadMoreOnScrollOptions) {
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const sentinel = sentinelRef.current;
    if (!sentinel) {
      return;
    }

    const root = getScrollParent(sentinel);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMore();
        }
      },
      { root, rootMargin },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [enabled, observeKey, onLoadMore, rootMargin, sentinelRef]);
}
