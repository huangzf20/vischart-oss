import { ChevronDown, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchPlazaTemplates,
  PLAZA_TYPE_FILTER_OPTIONS,
  type PlazaTemplateCard,
  type PlazaTypeFilter,
  toPlazaSearchQuery,
} from '../../lib/plazaTemplatesClient';
import { useOutsideClick } from '../../lib/useOutsideClick';
import { useLoadMoreOnScroll } from './useLoadMoreOnScroll';
import styles from './CanvasTemplateGallery.module.css';

type CanvasTemplateGalleryProps = {
  onOpen: (template: PlazaTemplateCard) => void;
};

/**
 * Canvas left-panel template gallery: plaza list API + type dropdown.
 * Author: Mike
 */

export function CanvasTemplateGallery({ onOpen }: CanvasTemplateGalleryProps) {
  const [typeFilter, setTypeFilter] = useState<PlazaTypeFilter>('all');
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [items, setItems] = useState<PlazaTemplateCard[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plazaSearchQuery = toPlazaSearchQuery(searchQuery);
  const loadingMoreRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const typeMenuRef = useRef<HTMLDivElement | null>(null);

  useOutsideClick(typeMenuRef, typeMenuOpen, () => setTypeMenuOpen(false));

  const typeLabel =
    PLAZA_TYPE_FILTER_OPTIONS.find((option) => option.value === typeFilter)?.label ?? 'All';

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true);
        setError(null);
        setPage(1);
        try {
          const result = await fetchPlazaTemplates({
            page: 1,
            pageSize: 24,
            query: plazaSearchQuery,
            type: typeFilter,
          });
          if (cancelled) {
            return;
          }
          setItems(result.items);
          setHasMore(result.hasMore);
          setPage(1);
        } catch (loadError) {
          if (cancelled) {
            return;
          }
          setItems([]);
          setHasMore(false);
          setError(loadError instanceof Error ? loadError.message : 'Could not load templates.');
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      })();
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [plazaSearchQuery, typeFilter]);

  const loadMore = useCallback(() => {
    if (!hasMore || loading || loadingMoreRef.current) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);
    const nextPage = page + 1;
    void (async () => {
      try {
        const result = await fetchPlazaTemplates({
          page: nextPage,
          pageSize: 24,
          query: plazaSearchQuery,
          type: typeFilter,
        });
        setItems((current) => {
          const seen = new Set(current.map((item) => item.id));
          return [...current, ...result.items.filter((item) => !seen.has(item.id))];
        });
        setPage(nextPage);
        setHasMore(result.hasMore);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Could not load more templates.');
      } finally {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    })();
  }, [hasMore, loading, page, plazaSearchQuery, typeFilter]);

  useLoadMoreOnScroll({
    enabled: hasMore && !loading && !loadingMore && items.length > 0,
    observeKey: items.length,
    onLoadMore: loadMore,
    sentinelRef,
  });

  return (
    <div className={styles.root}>
      <div className={styles.filters}>
        <div className={styles.typeDropdown} ref={typeMenuRef}>
          <button
            aria-expanded={typeMenuOpen}
            aria-haspopup="listbox"
            aria-label="Template type"
            className={`${styles.typeTrigger}${typeMenuOpen ? ` ${styles.typeTriggerOpen}` : ''}`}
            onClick={() => setTypeMenuOpen((open) => !open)}
            type="button"
          >
            <span>{typeLabel}</span>
            <ChevronDown aria-hidden="true" size={14} />
          </button>
          {typeMenuOpen ? (
            <ul aria-label="Template type" className={styles.typeMenu} role="listbox">
              {PLAZA_TYPE_FILTER_OPTIONS.map((option) => (
                <li key={option.value}>
                  <button
                    aria-selected={option.value === typeFilter}
                    className={
                      option.value === typeFilter ? styles.typeOptionActive : undefined
                    }
                    onClick={() => {
                      setTypeFilter(option.value);
                      setTypeMenuOpen(false);
                    }}
                    role="option"
                    type="button"
                  >
                    {option.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <label className={styles.searchBox}>
          <Search size={14} />
          <input
            aria-label="Search templates"
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search"
            value={searchQuery}
          />
        </label>
      </div>

      {error ? <p className={styles.statusError}>{error}</p> : null}

      {loading ? (
        <p className={styles.status}>Loading templates…</p>
      ) : items.length > 0 ? (
        <>
          <div className={styles.grid}>
            {items.map((template) => (
              <button
                className={styles.card}
                key={template.id}
                onClick={() => onOpen(template)}
                type="button"
              >
                <span className={styles.preview}>
                  {template.previewUrl ? (
                    <img alt="" draggable={false} src={template.previewUrl} />
                  ) : (
                    <span
                      className={styles.previewFallback}
                      style={{ background: template.accent }}
                    />
                  )}
                </span>
                <span className={styles.cardMeta}>
                  <strong>{template.title}</strong>
                  <span>{template.tag}</span>
                </span>
              </button>
            ))}
          </div>
          <div className={styles.sentinel} ref={sentinelRef} />
          {loadingMore ? <p className={styles.status}>Loading more…</p> : null}
        </>
      ) : !error ? (
        <p className={styles.status}>
          {plazaSearchQuery ? 'No templates match your search.' : 'No templates yet.'}
        </p>
      ) : null}
    </div>
  );
}
