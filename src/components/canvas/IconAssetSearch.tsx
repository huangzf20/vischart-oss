/** Author: Mike */

import { ArrowLeft, ImageOff, Search } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchStyledCanvasIconMarkup } from '../../lib/canvasIconSvg';
import { svgMarkupToDataUrl } from '../../lib/canvasSvgImage';
import {
  computeAnchoredPopoverPosition,
  readViewportSize,
} from '../../lib/anchoredPopover';
import {
  COLLECTION_PAGE_SIZE,
  formatIconifyIconHoverTitle,
  formatIconifyIconLabel,
  getIconifyCcByAttributionLinks,
  getIconifyIconSrc,
  getIconifyIconSrcFromId,
  getIconifyInsertPayload,
  listIconifyCollectionIcons,
  listIconifyCollections,
  parseIconifyId,
  searchIconifyIcons,
  type IconifyCcByAttributionLinks,
  type IconifyCollectionInfo,
} from '../../lib/iconifyIcons';
import styles from './IconAssetSearch.module.css';

type IconAssetSearchProps = {
  layout?: 'compact' | 'wide';
  onInsertImage: (payload: {
    alt: string;
    src: string;
    width?: number;
    height?: number;
    fit?: 'contain' | 'cover';
  }) => void;
};

type BrowseMode = 'collections' | 'collection' | 'search';

const ATTRIBUTION_POPOVER_WIDTH = 220;
const ATTRIBUTION_POPOVER_HEIGHT = 96;
const ATTRIBUTION_HIDE_MS = 160;

function AttributionLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} onClick={(event) => event.stopPropagation()} rel="noreferrer" target="_blank">
      {children}
    </a>
  );
}

function IconPreview({ src }: { src: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [result, setResult] = useState<{ src: string; url: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void fetchStyledCanvasIconMarkup(src, {}).then((markup) => {
        if (!cancelled) setResult({ src, url: markup ? svgMarkupToDataUrl(markup) : null });
      });
    };

    // Collection samples span hundreds of sets: only load nearby cards.
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          load();
        }
      },
      { rootMargin: '200px' },
    );
    if (observer && ref.current) observer.observe(ref.current);
    else load();

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [src]);

  const current = result?.src === src ? result : null;
  return (
    <span className={styles.preview} ref={ref} aria-busy={!current}>
      {current?.url ? <img alt="" src={current.url} /> : current ? (
        <span role="img" aria-label="Icon unavailable" title="Icon unavailable. Reopen this collection to retry.">
          <ImageOff aria-hidden="true" size={20} />
        </span>
      ) : null}
    </span>
  );
}

export function IconAssetSearch({ layout = 'compact', onInsertImage }: IconAssetSearchProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [collections, setCollections] = useState<IconifyCollectionInfo[]>([]);
  const [activeCollection, setActiveCollection] = useState<IconifyCollectionInfo | null>(null);
  const [collectionIcons, setCollectionIcons] = useState<string[]>([]);
  const [searchIcons, setSearchIcons] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(COLLECTION_PAGE_SIZE);
  const [collectionsLoading, setCollectionsLoading] = useState(true);
  const [collectionsError, setCollectionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredAttribution, setHoveredAttribution] = useState<IconifyCcByAttributionLinks | null>(
    null,
  );
  const [popoverPosition, setPopoverPosition] = useState<{ left: number; top: number } | null>(
    null,
  );
  const hoverAnchorRef = useRef<HTMLElement | null>(null);
  const hideHoverTimerRef = useRef<number | null>(null);

  const mode: BrowseMode = debouncedQuery.trim()
    ? 'search'
    : activeCollection
      ? 'collection'
      : 'collections';

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setCollectionsLoading(true);
    setCollectionsError(null);

    void listIconifyCollections()
      .then((next) => {
        if (!cancelled) {
          setCollections(next);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCollectionsError(err instanceof Error ? err.message : 'Failed to load icon collections.');
          setCollections([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCollectionsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const collectionsByPrefix = useMemo(
    () => new Map(collections.map((collection) => [collection.prefix, collection])),
    [collections],
  );

  const clearHoverTimer = () => {
    if (hideHoverTimerRef.current !== null) {
      window.clearTimeout(hideHoverTimerRef.current);
      hideHoverTimerRef.current = null;
    }
  };

  const hideAttribution = () => {
    clearHoverTimer();
    hoverAnchorRef.current = null;
    setHoveredAttribution(null);
    setPopoverPosition(null);
  };

  const scheduleHideAttribution = () => {
    clearHoverTimer();
    hideHoverTimerRef.current = window.setTimeout(() => {
      hideAttribution();
    }, ATTRIBUTION_HIDE_MS);
  };

  const showAttribution = (
    element: HTMLElement,
    attribution: IconifyCcByAttributionLinks,
  ) => {
    clearHoverTimer();
    hoverAnchorRef.current = element;
    setHoveredAttribution(attribution);
  };

  useEffect(() => {
    return () => {
      clearHoverTimer();
    };
  }, []);

  useEffect(() => {
    if (hideHoverTimerRef.current !== null) {
      window.clearTimeout(hideHoverTimerRef.current);
      hideHoverTimerRef.current = null;
    }
    hoverAnchorRef.current = null;
    setHoveredAttribution(null);
    setPopoverPosition(null);
  }, [mode, debouncedQuery, activeCollection]);

  useLayoutEffect(() => {
    if (!hoveredAttribution) {
      setPopoverPosition(null);
      return;
    }

    const update = () => {
      const anchor = hoverAnchorRef.current;
      if (!anchor) {
        return;
      }

      setPopoverPosition(
        computeAnchoredPopoverPosition({
          anchor: anchor.getBoundingClientRect(),
          popover: {
            width: ATTRIBUTION_POPOVER_WIDTH,
            height: ATTRIBUTION_POPOVER_HEIGHT,
          },
          viewport: readViewportSize(),
          gap: 4,
          margin: 8,
          minTop: 8,
        }),
      );
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [hoveredAttribution]);

  useEffect(() => {
    if (mode !== 'collection' || !activeCollection) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setVisibleCount(COLLECTION_PAGE_SIZE);

    void listIconifyCollectionIcons(activeCollection.prefix)
      .then((next) => {
        if (!cancelled) {
          setCollectionIcons(next);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load collection icons.');
          setCollectionIcons([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, activeCollection]);

  useEffect(() => {
    if (mode !== 'search') {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void searchIconifyIcons(debouncedQuery)
      .then((next) => {
        if (!cancelled) {
          setSearchIcons(next);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Icon search failed.');
          setSearchIcons([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, debouncedQuery]);

  const icons = mode === 'search' ? searchIcons : mode === 'collection' ? collectionIcons : [];
  const visibleIcons = mode === 'collection' ? icons.slice(0, visibleCount) : icons;
  const canLoadMore = mode === 'collection' && visibleCount < icons.length;
  const viewError = mode === 'collections' ? collectionsError : error;
  const viewLoading = mode === 'collections' ? collectionsLoading : loading;

  return (
    <div className={layout === 'wide' ? `${styles.root} ${styles.rootWide}` : styles.root}>
      <input
        aria-label="Search icons"
        className={styles.searchInput}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search icons"
        type="search"
        value={query}
      />

      {mode === 'collection' && activeCollection ? (
        <div className={styles.toolbar}>
          <button
            className={styles.backButton}
            onClick={() => {
              setActiveCollection(null);
              setCollectionIcons([]);
            }}
            type="button"
          >
            <ArrowLeft aria-hidden="true" size={14} />
            Collections
          </button>
          <span className={styles.toolbarTitle}>{activeCollection.name}</span>
        </div>
      ) : null}

      {viewError ? (
        <p className={styles.status}>{viewError}</p>
      ) : viewLoading ? (
        <p className={styles.status}>Loading…</p>
      ) : mode === 'collections' ? (
        collections.length === 0 ? (
          <p className={styles.status}>
            <Search aria-hidden="true" size={14} /> No collections found
          </p>
        ) : (
          <div className={layout === 'wide' ? styles.scrollArea : undefined}>
            <div className={layout === 'wide' ? `${styles.grid} ${styles.gridWide}` : styles.grid}>
              {collections.map((collection) => {
                const sample = collection.samples[0];
                const previewSrc = sample
                  ? getIconifyIconSrc(collection.prefix, sample)
                  : undefined;

                return (
                  <button
                    className={styles.card}
                    key={collection.prefix}
                    onClick={() => setActiveCollection(collection)}
                    title={`${collection.name} (${collection.total})`}
                    type="button"
                  >
                    {previewSrc ? <IconPreview src={previewSrc} /> : <span className={styles.preview} />}
                    <span className={styles.label}>{collection.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )
      ) : visibleIcons.length === 0 ? (
        <p className={styles.status}>
          <Search aria-hidden="true" size={14} /> No icons found
        </p>
      ) : (
        <div className={layout === 'wide' ? styles.scrollArea : undefined}>
          <div className={layout === 'wide' ? `${styles.grid} ${styles.gridWide}` : styles.grid}>
            {visibleIcons.map((iconId) => {
              const src = getIconifyIconSrcFromId(iconId);
              if (!src) {
                return null;
              }

              const parsed = parseIconifyId(iconId);
              const collection = parsed
                ? (collectionsByPrefix.get(parsed.prefix) ??
                  (activeCollection?.prefix === parsed.prefix ? activeCollection : undefined))
                : undefined;
              const attribution = collection
                ? getIconifyCcByAttributionLinks(iconId, collection)
                : null;

              return (
                <button
                  aria-label={formatIconifyIconHoverTitle(iconId, collection)}
                  className={styles.card}
                  key={iconId}
                  onClick={() => {
                    hideAttribution();
                    onInsertImage(getIconifyInsertPayload(iconId));
                  }}
                  onMouseEnter={
                    attribution
                      ? (event) => showAttribution(event.currentTarget, attribution)
                      : undefined
                  }
                  onMouseLeave={attribution ? scheduleHideAttribution : undefined}
                  title={attribution ? undefined : iconId}
                  type="button"
                >
                  <IconPreview src={src} />
                  <span className={styles.label}>{formatIconifyIconLabel(iconId)}</span>
                </button>
              );
            })}
          </div>
          {canLoadMore ? (
            <button
              className={styles.loadMore}
              onClick={() => setVisibleCount((count) => count + COLLECTION_PAGE_SIZE)}
              type="button"
            >
              Load more ({icons.length - visibleCount} left)
            </button>
          ) : null}
        </div>
      )}
      {hoveredAttribution && popoverPosition
        ? createPortal(
            <div
              className={styles.attributionPopover}
              onMouseEnter={clearHoverTimer}
              onMouseLeave={scheduleHideAttribution}
              style={{ left: popoverPosition.left, top: popoverPosition.top }}
            >
              <p className={styles.attributionTitle}>"{hoveredAttribution.iconLabel}"</p>
              {hoveredAttribution.authorName ? (
                <p>
                  by{' '}
                  {hoveredAttribution.authorUrl ? (
                    <AttributionLink href={hoveredAttribution.authorUrl}>
                      {hoveredAttribution.authorName}
                    </AttributionLink>
                  ) : (
                    hoveredAttribution.authorName
                  )}
                </p>
              ) : null}
              <p>
                from{' '}
                <AttributionLink href={hoveredAttribution.collectionUrl}>
                  {hoveredAttribution.collectionName}
                </AttributionLink>
              </p>
              <p>
                <AttributionLink href={hoveredAttribution.licenseUrl}>
                  {hoveredAttribution.licenseTitle}
                </AttributionLink>
              </p>
            </div>,
            globalThis.document.body,
          )
        : null}
    </div>
  );
}
