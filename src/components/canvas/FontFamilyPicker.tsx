import { Search, Type } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BrandFont } from '../../lib/brandModel';
import { loadBrandFonts } from '../../lib/brandFonts';
import { canvasFontOptions, isCanvasSystemFont } from '../../lib/fonts';
import {
  buildGoogleFontFamilyValue,
  extractFontFace,
  loadGoogleFont,
  searchGoogleFonts,
  type GoogleFontFamily,
} from '../../lib/googleFonts';
import { addRecentFont, getRecentFonts, type RecentFontEntry } from '../../lib/recentFonts';
import styles from './FontFamilyPicker.module.css';

type FontFamilyPickerProps = {
  /**
   * Current brand fonts. Pass this prop (even as `[]`) to show the Brand tab first.
   * Omit entirely in brand settings so the Brand tab is hidden.
   */
  brandFonts?: BrandFont[];
  compact?: boolean;
  onChange: (fontFamily: string) => void;
  value: string;
};

type FontPickerItem = GoogleFontFamily & {
  value?: string;
};

type FontTab = 'brand' | 'all' | 'recent';

const PANEL_WIDTH = 400;
const PAGE_SIZE = 28;
const PREVIEW_SAMPLE = 'Aa The quick brown fox 123';
const VIEWPORT_MARGIN = 24;
const MIN_TOP = 48;

function getViewportSize() {
  return {
    width: window.visualViewport?.width ?? document.documentElement.clientWidth,
    height: window.visualViewport?.height ?? document.documentElement.clientHeight,
  };
}

function computePanelPosition(
  triggerRect: DOMRect,
  panelSize: { width: number; height: number },
) {
  const { width: panelWidth, height: panelHeight } = panelSize;
  const { width: viewportWidth, height: viewportHeight } = getViewportSize();

  let left = triggerRect.left;
  if (left + panelWidth > viewportWidth - VIEWPORT_MARGIN) {
    left = triggerRect.right - panelWidth;
  }
  if (left + panelWidth > viewportWidth - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, viewportWidth - panelWidth - VIEWPORT_MARGIN);
  }
  left = Math.max(VIEWPORT_MARGIN, left);

  let top = triggerRect.bottom + 12;
  if (top + panelHeight > viewportHeight - VIEWPORT_MARGIN) {
    top = Math.max(MIN_TOP, triggerRect.top - panelHeight - 12);
  }
  top = Math.max(MIN_TOP, top);

  return { top, left };
}

function currentFontLabel(fontFamily: string): string {
  const exactMatch = canvasFontOptions.find((option) => option.value === fontFamily);
  if (exactMatch) {
    return exactMatch.label;
  }
  return extractFontFace(fontFamily) ?? 'System UI';
}

function dedupeFonts(fonts: FontPickerItem[]): FontPickerItem[] {
  const seen = new Set<string>();
  return fonts.filter((font) => {
    if (seen.has(font.family)) {
      return false;
    }
    seen.add(font.family);
    return true;
  });
}

const recommended: FontPickerItem[] = canvasFontOptions.map((option) => ({
  family: option.face,
  category: option.category,
  value: option.value,
}));

function recentEntryToPickerItem(entry: RecentFontEntry): FontPickerItem {
  return {
    family: entry.family,
    category: entry.category,
    value: entry.value,
  };
}

function brandFontToPickerItem(font: BrandFont): FontPickerItem {
  return {
    family: font.family,
    category: 'Sans Serif',
    value: font.value,
  };
}

function loadPickerFont(family: string, brandFonts?: BrandFont[]) {
  if (!family.trim() || isCanvasSystemFont(family)) {
    return;
  }
  const brandFont = brandFonts?.find((font) => font.family === family);
  if (brandFont?.source === 'upload') {
    void loadBrandFonts([brandFont]);
    return;
  }
  void loadGoogleFont(family);
}

export function FontFamilyPicker({
  brandFonts,
  compact = false,
  onChange,
  value,
}: FontFamilyPickerProps) {
  const showBrandTab = brandFonts !== undefined;
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FontTab>(() => (showBrandTab ? 'brand' : 'all'));
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [fonts, setFonts] = useState<FontPickerItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentFonts, setRecentFonts] = useState<RecentFontEntry[]>(() => getRecentFonts());
  const [panelPosition, setPanelPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const requestVersionRef = useRef(0);
  const nextOffsetRef = useRef(0);
  const selectedFace = currentFontLabel(value);
  const isFreeFontsTab = activeTab === 'all';
  const isBrowsing = isFreeFontsTab && !debouncedQuery.trim();
  const isRecentTab = activeTab === 'recent';
  const isBrandTab = activeTab === 'brand';

  useEffect(() => {
    if (activeTab === 'brand' && !showBrandTab) {
      setActiveTab('all');
    }
  }, [activeTab, showBrandTab]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const fetchPage = useCallback(async (input: { query: string; append: boolean }) => {
    const version = ++requestVersionRef.current;
    const offset = input.append ? nextOffsetRef.current : 0;
    const browsing = !input.query.trim();

    if (input.append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setError(null);
      nextOffsetRef.current = 0;
    }

    try {
      const result = await searchGoogleFonts({
        query: input.query,
        limit: PAGE_SIZE,
        offset,
      });

      if (version !== requestVersionRef.current) {
        return;
      }

      nextOffsetRef.current = offset + result.fonts.length;
      setHasMore(result.hasMore);

      setFonts((current) => {
        if (input.append) {
          return dedupeFonts([...current, ...result.fonts]);
        }

        if (browsing) {
          return dedupeFonts([...recommended, ...result.fonts]);
        }

        return dedupeFonts(result.fonts);
      });
    } catch (searchError) {
      if (version !== requestVersionRef.current) {
        return;
      }

      setError(searchError instanceof Error ? searchError.message : 'Font search failed.');
      if (!input.append) {
        setFonts(browsing ? recommended : []);
        setHasMore(false);
        nextOffsetRef.current = 0;
      }
    } finally {
      if (version === requestVersionRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    setRecentFonts(getRecentFonts());
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    if (isBrandTab) {
      setLoading(false);
      setLoadingMore(false);
      setError(null);
      setHasMore(false);
      setFonts((brandFonts ?? []).map(brandFontToPickerItem));
      return;
    }

    if (isRecentTab) {
      setLoading(false);
      setLoadingMore(false);
      setError(null);
      setHasMore(false);
      setFonts(recentFonts.map(recentEntryToPickerItem));
      return;
    }

    setFonts(isBrowsing ? recommended : []);
    void fetchPage({ query: debouncedQuery, append: false });
  }, [
    brandFonts,
    debouncedQuery,
    fetchPage,
    isBrandTab,
    isBrowsing,
    isRecentTab,
    open,
    recentFonts,
  ]);

  useEffect(() => {
    if (!open || !listRef.current) {
      return;
    }

    const list = listRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }

          const family = (entry.target as HTMLElement).dataset.fontFamily;
          if (family) {
            loadPickerFont(family, brandFonts);
          }
        }
      },
      { root: list, rootMargin: '80px' },
    );

    const buttons = list.querySelectorAll('[data-font-family]');
    buttons.forEach((button) => observer.observe(button));

    return () => observer.disconnect();
  }, [brandFonts, fonts, open]);

  useEffect(() => {
    if (!open || isCanvasSystemFont(selectedFace)) {
      return;
    }

    loadPickerFont(selectedFace, brandFonts);
  }, [brandFonts, open, selectedFace]);

  useEffect(() => {
    if (!open || !isFreeFontsTab || !hasMore || loading || loadingMore) {
      return;
    }

    const sentinel = sentinelRef.current;
    const list = listRef.current;
    if (!sentinel || !list) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }

        void fetchPage({
          query: debouncedQuery,
          append: true,
        });
      },
      { root: list, rootMargin: '120px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [debouncedQuery, fetchPage, hasMore, isFreeFontsTab, loading, loadingMore, open]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !panelRef.current) {
      return;
    }

    const updatePosition = () => {
      if (!triggerRef.current || !panelRef.current) {
        return;
      }

      setPanelPosition(
        computePanelPosition(triggerRef.current.getBoundingClientRect(), {
          width: panelRef.current.offsetWidth || PANEL_WIDTH,
          height: panelRef.current.offsetHeight,
        }),
      );
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [open, fonts.length, loading, loadingMore, error, isFreeFontsTab, showBrandTab]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (font: FontPickerItem) => {
    const nextValue =
      font.value ?? buildGoogleFontFamilyValue(font.family, font.category);
    setRecentFonts(
      addRecentFont({
        family: font.family,
        value: nextValue,
        category: font.category,
      }),
    );
    loadPickerFont(font.family, brandFonts);
    onChange(nextValue);
    setOpen(false);
  };

  const selectTab = (tab: FontTab) => {
    setActiveTab(tab);
    if (tab !== 'all') {
      setQuery('');
      setDebouncedQuery('');
    }
  };

  const emptyMessage = isBrandTab
    ? 'No brand fonts'
    : isRecentTab
      ? 'No recent fonts'
      : 'No fonts found';

  return (
    <div className={styles.wrapper}>
      <button
        className={`${styles.trigger} ${compact ? styles.compact : ''} ${open ? styles.open : ''}`}
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        type="button"
      >
        <Type aria-hidden className={styles.triggerIcon} size={compact ? 12 : 15} />
        <span className={styles.triggerLabel} style={{ fontFamily: value }}>
          {selectedFace}
        </span>
      </button>

      {open
        ? createPortal(
            <div
              className={styles.panel}
              ref={panelRef}
              style={{ top: panelPosition.top, left: panelPosition.left, width: PANEL_WIDTH }}
            >
              <div className={styles.toolbar}>
                <div className={styles.tabs} role="tablist">
                  {showBrandTab ? (
                    <button
                      aria-selected={activeTab === 'brand'}
                      className={
                        activeTab === 'brand' ? `${styles.tab} ${styles.tabActive}` : styles.tab
                      }
                      onClick={() => selectTab('brand')}
                      role="tab"
                      type="button"
                    >
                      Brand
                    </button>
                  ) : null}
                  <button
                    aria-selected={activeTab === 'all'}
                    className={activeTab === 'all' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                    onClick={() => selectTab('all')}
                    role="tab"
                    type="button"
                  >
                    Free Fonts
                  </button>
                  <button
                    aria-selected={activeTab === 'recent'}
                    className={
                      activeTab === 'recent' ? `${styles.tab} ${styles.tabActive}` : styles.tab
                    }
                    onClick={() => selectTab('recent')}
                    role="tab"
                    type="button"
                  >
                    Recent
                  </button>
                </div>

                <div
                  aria-hidden={!isFreeFontsTab}
                  className={
                    isFreeFontsTab
                      ? styles.searchInline
                      : `${styles.searchInline} ${styles.searchInlineHidden}`
                  }
                >
                  <Search aria-hidden className={styles.searchIcon} size={13} />
                  <input
                    autoFocus={isFreeFontsTab}
                    className={styles.searchInput}
                    disabled={!isFreeFontsTab}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search..."
                    tabIndex={isFreeFontsTab ? 0 : -1}
                    value={query}
                  />
                </div>
              </div>

              {error ? <p className={styles.error}>{error}</p> : null}

              <div className={styles.list} ref={listRef}>
                {fonts.map((font) => {
                  const face = font.family;
                  const isSelected = !isBrandTab && face === selectedFace;
                  const previewFontFamily =
                    font.value ?? buildGoogleFontFamilyValue(face, font.category);

                  return (
                    <button
                      className={`${styles.option} ${isSelected ? styles.optionSelected : ''}`}
                      data-font-family={isCanvasSystemFont(face) ? undefined : face}
                      key={face}
                      onClick={() => handleSelect(font)}
                      type="button"
                    >
                      <span className={styles.optionLine}>
                        <span className={styles.optionName}>{face}</span>
                        <span
                          className={styles.optionSample}
                          style={{ fontFamily: previewFontFamily }}
                        >
                          {PREVIEW_SAMPLE}
                        </span>
                      </span>
                    </button>
                  );
                })}

                <div className={styles.listFooter} ref={isFreeFontsTab ? sentinelRef : undefined}>
                  {loading || loadingMore ? (
                    <p className={styles.status}>Loading...</p>
                  ) : null}
                  {!loading && !loadingMore && !error && fonts.length === 0 ? (
                    <p className={styles.status}>{emptyMessage}</p>
                  ) : null}
                  {isFreeFontsTab && !loading && !loadingMore && fonts.length > 0 && !hasMore ? (
                    <p className={styles.status}>All fonts loaded</p>
                  ) : null}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
