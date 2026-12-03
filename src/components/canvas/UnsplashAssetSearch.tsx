import { Download, ImagePlus, Pencil, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadUrl } from '../../lib/downloadUrl';
import { splitIntoMasonryColumns } from '../../lib/masonryColumns';
import { hasMoreItems, hasMorePages } from '../../lib/scrollParent';
import {
  listUserAssets,
  resolveUserAssetDisplayUrls,
  type UserAssetRecord,
} from '../../lib/userAssetStore';
import {
  searchUnsplashPhotos,
  trackUnsplashDownload,
  unsplashAttributionUrl,
  type UnsplashPhoto,
  type UnsplashSearchType,
} from '../../lib/unsplash';
import styles from './UnsplashAssetSearch.module.css';
import { UserAssetGrid, userAssetInsertAlt } from './UserAssetGrid';
import { useLoadMoreOnScroll } from './useLoadMoreOnScroll';

type AssetTab = UnsplashSearchType | 'my';

type UnsplashAssetSearchProps = {
  initialQuery?: string;
  layout?: 'compact' | 'wide';
  onImageAction?: (action: 'edit' | 'reference', image: { label?: string; url: string }) => void;
  onInsertImage: (payload: {
    alt: string;
    src: string;
    width?: number;
    height?: number;
    fit?: 'contain' | 'cover';
    probeSrc?: string;
  }) => void;
};

const assetTabs: Array<{ id: AssetTab; label: string }> = [
  { id: 'photos', label: 'Photos' },
  { id: 'illustrations', label: 'Illustrations' },
  { id: 'my', label: 'My' },
];

const UNSPLASH_PER_PAGE = 20;

export function createUnsplashImageInsertPayload(photo: UnsplashPhoto) {
  return {
    alt: photo.altDescription,
    src: photo.regularUrl,
    width: photo.width,
    height: photo.height,
    fit: 'cover' as const,
  };
}

export function UnsplashAssetSearch({
  initialQuery = '',
  layout = 'compact',
  onImageAction,
  onInsertImage,
}: UnsplashAssetSearchProps) {
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<AssetTab>('photos');
  const [photos, setPhotos] = useState<UnsplashPhoto[]>([]);
  const [photoPage, setPhotoPage] = useState(1);
  const [photoTotalPages, setPhotoTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [myAssets, setMyAssets] = useState<UserAssetRecord[]>([]);
  const [myPage, setMyPage] = useState(1);
  const [myTotal, setMyTotal] = useState(0);
  const [myLoading, setMyLoading] = useState(false);
  const [myLoadingMore, setMyLoadingMore] = useState(false);
  const [myError, setMyError] = useState<string | null>(null);
  const [myLoadMoreError, setMyLoadMoreError] = useState<string | null>(null);
  const [myActionError, setMyActionError] = useState<string | null>(null);
  const photoSentinelRef = useRef<HTMLDivElement>(null);
  const mySentinelRef = useRef<HTMLDivElement>(null);
  const photoRequestIdRef = useRef(0);
  const myRequestIdRef = useRef(0);
  const isMyTab = activeTab === 'my';
  const photosHasMore = hasMorePages(photoPage, photoTotalPages);
  const myHasMore = hasMoreItems(myAssets.length, myTotal);
  const photoColumnCount = layout === 'wide' ? 3 : 2;
  const photoColumns = splitIntoMasonryColumns(photos, photoColumnCount);

  const loadMyAssets = useCallback(async (page: number, append: boolean) => {
    const requestId = ++myRequestIdRef.current;
    if (append) {
      setMyLoadingMore(true);
    } else {
      setMyLoading(true);
    }
    setMyError(null);
    setMyLoadMoreError(null);

    try {
      const result = await listUserAssets({ page });
      const items = resolveUserAssetDisplayUrls(result.items);
      if (requestId !== myRequestIdRef.current) {
        return;
      }

      setMyAssets((prev) => (append ? [...prev, ...items] : items));
      setMyPage(result.page);
      setMyTotal(result.total);
    } catch (loadError) {
      if (requestId !== myRequestIdRef.current) {
        return;
      }
      const message =
        loadError instanceof Error ? loadError.message : 'Failed to load assets.';
      if (append) {
        setMyLoadMoreError(message);
      } else {
        setMyAssets([]);
        setMyTotal(0);
        setMyError(message);
      }
    } finally {
      if (requestId === myRequestIdRef.current) {
        setMyLoading(false);
        setMyLoadingMore(false);
      }
    }
  }, []);

  const loadPhotos = useCallback(
    async (page: number, append: boolean, searchType: UnsplashSearchType, searchQuery: string) => {
      const requestId = ++photoRequestIdRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setLoadMoreError(null);

      try {
        const result = await searchUnsplashPhotos({
          query: searchQuery,
          type: searchType,
          page,
          perPage: UNSPLASH_PER_PAGE,
        });
        if (requestId !== photoRequestIdRef.current) {
          return;
        }

        setPhotos((prev) => (append ? [...prev, ...result.photos] : result.photos));
        setPhotoPage(result.page);
        setPhotoTotalPages(result.totalPages);
      } catch (searchError) {
        if (requestId !== photoRequestIdRef.current) {
          return;
        }
        const message =
          searchError instanceof Error ? searchError.message : 'Search failed.';
        if (append) {
          setLoadMoreError(message);
        } else {
          setPhotos([]);
          setPhotoTotalPages(0);
          setError(message);
        }
      } finally {
        if (requestId === photoRequestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!isMyTab) {
      return;
    }

    void loadMyAssets(1, false);
  }, [isMyTab, loadMyAssets]);

  useEffect(() => {
    if (activeTab !== 'photos' && activeTab !== 'illustrations') {
      return;
    }

    void loadPhotos(1, false, activeTab, debouncedQuery);
  }, [activeTab, debouncedQuery, loadPhotos]);

  const loadMorePhotos = useCallback(() => {
    if (
      (activeTab !== 'photos' && activeTab !== 'illustrations') ||
      !photosHasMore ||
      loading ||
      loadingMore
    ) {
      return;
    }
    void loadPhotos(photoPage + 1, true, activeTab, debouncedQuery);
  }, [
    activeTab,
    debouncedQuery,
    loadPhotos,
    loading,
    loadingMore,
    photoPage,
    photosHasMore,
  ]);

  const loadMoreMyAssets = useCallback(() => {
    if (!myHasMore || myLoading || myLoadingMore) {
      return;
    }
    void loadMyAssets(myPage + 1, true);
  }, [loadMyAssets, myHasMore, myLoading, myLoadingMore, myPage]);

  useLoadMoreOnScroll({
    enabled: !isMyTab && photosHasMore && !loading && !loadingMore && photos.length > 0,
    observeKey: photos.length,
    onLoadMore: loadMorePhotos,
    sentinelRef: photoSentinelRef,
  });

  useLoadMoreOnScroll({
    enabled: isMyTab && myHasMore && !myLoading && !myLoadingMore && myAssets.length > 0,
    observeKey: myAssets.length,
    onLoadMore: loadMoreMyAssets,
    sentinelRef: mySentinelRef,
  });

  const handleSelectPhoto = async (photo: UnsplashPhoto) => {
    try {
      await trackUnsplashDownload(photo.id);
    } catch {
      // Download tracking is best-effort; insertion should still proceed.
    }

    onInsertImage(createUnsplashImageInsertPayload(photo));
  };

  const handleSelectMyAsset = (asset: UserAssetRecord) => {
    onInsertImage({
      alt: userAssetInsertAlt(asset),
      src: asset.src,
      ...(asset.displayUrl ? { probeSrc: asset.displayUrl } : {}),
    });
  };

  const handleDownloadPhoto = async (photo: UnsplashPhoto) => {
    try {
      await trackUnsplashDownload(photo.id);
    } catch {
      // Download tracking is best-effort; file download should still proceed.
    }
    try {
      await downloadUrl(photo.regularUrl, `unsplash-${photo.id}.jpg`);
    } catch (error) {
      console.error('[UnsplashAssetSearch] Failed to download image', error);
    }
  };

  const handleMyAssetAction = (action: 'edit' | 'reference', asset: UserAssetRecord) => {
    if (!asset.displayUrl) {
      return;
    }
    onImageAction?.(action, { url: asset.displayUrl, label: userAssetInsertAlt(asset) });
  };

  const handleMyAssetDeleted = (asset: UserAssetRecord) => {
    setMyAssets((prev) => prev.filter((item) => item.id !== asset.id));
    setMyTotal((prev) => Math.max(0, prev - 1));
    setMyActionError(null);
  };

  return (
    <div className={layout === 'wide' ? `${styles.root} ${styles.rootWide}` : styles.root}>
      <div className={styles.stickyChrome}>
        <div className={styles.tabs} role="tablist">
          {assetTabs.map((tab) => (
            <button
              aria-selected={activeTab === tab.id}
              className={activeTab === tab.id ? `${styles.tab} ${styles.tabActive}` : styles.tab}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              role="tab"
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!isMyTab ? (
          <input
            aria-label="Search assets"
            className={styles.searchInput}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search photos and illustrations"
            type="search"
            value={query}
          />
        ) : null}
      </div>

      {isMyTab ? (
        <div className={styles.myPanel}>
          {myActionError ? <p className={styles.statusError}>{myActionError}</p> : null}
          <UserAssetGrid
            assets={myAssets}
            emptyLabel="No assets yet"
            error={myError}
            footer={
              myHasMore || myLoadingMore || myLoadMoreError ? (
                <div
                  className={
                    myLoadMoreError
                      ? `${styles.loadMoreStatus} ${styles.statusError}`
                      : styles.loadMoreStatus
                  }
                  ref={mySentinelRef}
                >
                  {myLoadingMore ? 'Loading more…' : null}
                  {!myLoadingMore && myLoadMoreError ? myLoadMoreError : null}
                </div>
              ) : null
            }
            loading={myLoading}
            onAssetAction={onImageAction ? handleMyAssetAction : undefined}
            onDeleteError={setMyActionError}
            onDeleted={handleMyAssetDeleted}
            onSelect={handleSelectMyAsset}
          />
        </div>
      ) : (
        <>
          {loading ? <p className={styles.status}>Searching…</p> : null}
          {!loading && error ? (
            <p className={`${styles.status} ${styles.statusError}`}>{error}</p>
          ) : null}
          {!loading && !error && photos.length === 0 ? (
            <p className={styles.status}>
              <Search aria-hidden="true" size={14} /> No results found
            </p>
          ) : null}

          {!loading && photos.length > 0 ? (
            <div className={layout === 'wide' ? styles.scrollArea : undefined}>
              <div
                className={
                  layout === 'wide' ? `${styles.masonry} ${styles.masonryWide}` : styles.masonry
                }
              >
                {photoColumns.map((column, columnIndex) => (
                  <div className={styles.masonryColumn} key={`photo-col-${columnIndex}`}>
                    {column.map((photo) => (
                      <div className={styles.card} key={photo.id}>
                        <button
                          aria-label={photo.altDescription}
                          className={styles.cardMain}
                          onClick={() => void handleSelectPhoto(photo)}
                          type="button"
                        >
                          <img
                            alt=""
                            className={styles.preview}
                            loading="lazy"
                            src={photo.thumbUrl}
                          />
                          <span className={styles.attribution}>
                            Photo by{' '}
                            <a
                              href={unsplashAttributionUrl(photo.authorProfileUrl)}
                              onClick={(event) => event.stopPropagation()}
                              rel="noreferrer"
                              target="_blank"
                            >
                              {photo.authorName}
                            </a>{' '}
                            on{' '}
                            <a
                              href={unsplashAttributionUrl('https://unsplash.com')}
                              onClick={(event) => event.stopPropagation()}
                              rel="noreferrer"
                              target="_blank"
                            >
                              Unsplash
                            </a>
                          </span>
                        </button>
                        <span className={styles.cardDownload}>
                          <button
                            aria-label="Download image"
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleDownloadPhoto(photo);
                            }}
                            title="Download"
                            type="button"
                          >
                            <Download size={13} />
                          </button>
                        </span>
                        {onImageAction ? (
                          <span className={styles.cardActions}>
                            <button
                              aria-label="Use as AI reference"
                              onClick={() =>
                                onImageAction('reference', {
                                  url: photo.regularUrl,
                                  label: photo.altDescription,
                                })
                              }
                              title="Use as AI reference"
                              type="button"
                            >
                              <ImagePlus size={13} />
                            </button>
                            <button
                              aria-label="Edit in AI Image"
                              onClick={() =>
                                onImageAction('edit', {
                                  url: photo.regularUrl,
                                  label: photo.altDescription,
                                })
                              }
                              title="Edit in AI Image"
                              type="button"
                            >
                              <Pencil size={13} />
                            </button>
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {photosHasMore || loadingMore || loadMoreError ? (
                <div
                  className={
                    loadMoreError
                      ? `${styles.loadMoreStatus} ${styles.statusError}`
                      : styles.loadMoreStatus
                  }
                  ref={photoSentinelRef}
                >
                  {loadingMore ? 'Loading more…' : null}
                  {!loadingMore && loadMoreError ? loadMoreError : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
