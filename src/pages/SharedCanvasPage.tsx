import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CanvasElementView } from '../components/canvas/CanvasElementView';
import { useCanvasFonts } from '../hooks/useCanvasFonts';
import { useImageNaturalSize } from '../hooks/useImageNaturalSize';
import { backgroundImageLayerStyle } from '../lib/backgroundTransform';
import {
  getSlideBackgroundStyle,
  normalizeCanvasDocument,
  resolveDocumentArtboard,
  type CanvasDocument,
} from '../lib/canvasModel';
import {
  CANVAS_MAX_ZOOM,
  clampShareZoomFactor,
  computeFitZoom,
  SHARE_ZOOM_FACTOR_STEP,
  shareDisplayZoom,
} from '../lib/canvasViewport';
import {
  imageAdjustmentsFilter,
  imageTemperatureTint,
  imageVignetteCss,
  resolveImageAdjustments,
  resolveImageOpacity,
  resolveImageVignette,
} from '../lib/imageStyle';
import {
  fetchPublicShare,
  type PublicSharePayload,
} from '../lib/projectShareClient';
import {
  clampSharePageIndex,
  SHARE_CHROME_IDLE_MS,
  shouldShowSharePager,
} from '../lib/sharedCanvasPager';
import { resolveDisplaySrc, resolveElementDisplaySrc } from '../lib/userAssets';
import styles from './SharedCanvasPage.module.css';

/**
 * Public read-only canvas viewer for share links.
 * Author: Mike
 */

type SharedCanvasPageProps = {
  token: string;
};

const FALLBACK_ARTBOARD = { width: 960, height: 540 };
const EMPTY_DOCUMENT: CanvasDocument = {
  activeSlideId: '',
  selectedElementIds: [],
  slides: [],
};

const noopPointer = () => {};
const noopSelect = () => {};

function useShareChrome() {
  const [chromeVisible, setChromeVisible] = useState(false);
  const hideTimerRef = useRef(0);

  const revealChrome = useCallback(() => {
    setChromeVisible(true);
    window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setChromeVisible(false);
    }, SHARE_CHROME_IDLE_MS);
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(hideTimerRef.current);
  }, []);

  return { chromeVisible, revealChrome };
}

export function SharedCanvasPage({ token }: SharedCanvasPageProps) {
  const [payload, setPayload] = useState<PublicSharePayload | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [fitZoom, setFitZoom] = useState(100);
  const [zoomFactor, setZoomFactor] = useState(1);
  const stageRef = useRef<HTMLElement | null>(null);
  const { chromeVisible, revealChrome } = useShareChrome();

  useEffect(() => {
    const root = globalThis.document.documentElement;
    const body = globalThis.document.body;
    root.classList.add('share-view');
    body.classList.add('share-view');
    return () => {
      root.classList.remove('share-view');
      body.classList.remove('share-view');
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    setPayload(null);
    setPageIndex(0);
    setFitZoom(100);
    setZoomFactor(1);

    void (async () => {
      try {
        const next = await fetchPublicShare(token);
        if (cancelled) {
          return;
        }
        setPayload({
          ...next,
          document: normalizeCanvasDocument(next.document),
        });
      } catch {
        if (!cancelled) {
          setError(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const canvasDocument = payload?.document ?? null;
  const fontsReady = useCanvasFonts(canvasDocument ?? EMPTY_DOCUMENT);

  const pageCount = canvasDocument?.slides.length ?? 0;
  const safeIndex = clampSharePageIndex(pageIndex, pageCount);
  const slide = canvasDocument?.slides[safeIndex];
  const artboardSize = useMemo(() => {
    if (!canvasDocument) {
      return FALLBACK_ARTBOARD;
    }
    return resolveDocumentArtboard(
      {
        ...canvasDocument,
        activeSlideId: slide?.id ?? canvasDocument.activeSlideId,
      },
      FALLBACK_ARTBOARD,
    );
  }, [canvasDocument, slide?.id]);

  const assetUrlMap = payload?.assetUrlMap ?? {};
  const zoom = shareDisplayZoom(fitZoom, zoomFactor);
  const zoomScale = zoom / 100;
  const canZoomOut = zoomFactor > 1;
  const canZoomIn = zoom < CANVAS_MAX_ZOOM;
  const scaledArtboardSize = {
    height: Math.round(artboardSize.height * zoomScale),
    width: Math.round(artboardSize.width * zoomScale),
  };

  const imageBackground = slide?.background?.image;
  const imageBackgroundSrc = imageBackground
    ? resolveDisplaySrc(imageBackground.src, assetUrlMap)
    : undefined;
  const backgroundImageSize = useImageNaturalSize(imageBackgroundSrc);
  const slideBackgroundStyle = getSlideBackgroundStyle(slide?.background);
  const imageBackgroundLayerStyle =
    imageBackground && imageBackgroundSrc && backgroundImageSize
      ? backgroundImageLayerStyle(
          artboardSize,
          backgroundImageSize,
          imageBackgroundSrc,
          {
            fit: imageBackground.fit,
            scale: imageBackground.scale,
            offsetX: imageBackground.offsetX,
            offsetY: imageBackground.offsetY,
          },
          { adjustments: imageBackground.adjustments },
        )
      : imageBackground && imageBackgroundSrc
        ? {
            position: 'absolute' as const,
            inset: 0,
            backgroundImage: `url("${imageBackgroundSrc}")`,
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat' as const,
            backgroundSize: imageBackground.fit ?? 'cover',
            filter: imageAdjustmentsFilter(resolveImageAdjustments(imageBackground)),
          }
        : undefined;
  const imageBackgroundTint = imageBackground
    ? imageTemperatureTint(resolveImageAdjustments(imageBackground))
    : null;
  const imageBackgroundVignetteCss = imageBackground
    ? imageVignetteCss(resolveImageVignette(imageBackground))
    : undefined;
  const imageBackgroundOpacity = imageBackground
    ? resolveImageOpacity(imageBackground)
    : 1;
  const hasSlideBackground = Boolean(slideBackgroundStyle) || Boolean(imageBackground);

  useLayoutEffect(() => {
    if (loading || !fontsReady || !canvasDocument) {
      return;
    }

    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    const fit = () => {
      setFitZoom(computeFitZoom(artboardSize, stage));
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [
    artboardSize.height,
    artboardSize.width,
    canvasDocument,
    fontsReady,
    loading,
    safeIndex,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      revealChrome();
      if (!shouldShowSharePager(pageCount)) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        setPageIndex((current) => clampSharePageIndex(current - 1, pageCount));
      } else if (event.key === 'ArrowRight') {
        setPageIndex((current) => clampSharePageIndex(current + 1, pageCount));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageCount, revealChrome]);

  if (loading || !fontsReady) {
    return (
      <div className={styles.page}>
        <div className={styles.centerMessage}>
          <p>Loading shared canvas…</p>
        </div>
      </div>
    );
  }

  if (error || !canvasDocument || !slide || !payload) {
    return (
      <div className={styles.page}>
        <div className={styles.centerMessage}>
          <h1>Link unavailable</h1>
          <p>This share link has expired or is no longer available.</p>
        </div>
      </div>
    );
  }

  const showPager = shouldShowSharePager(pageCount);

  return (
    <div
      className={styles.page}
      onPointerDown={revealChrome}
      onPointerMove={revealChrome}
    >
      <section aria-label="Shared canvas" className={styles.stage} ref={stageRef}>
        <div
          className={styles.scaleFrame}
          style={{
            height: `${scaledArtboardSize.height}px`,
            width: `${scaledArtboardSize.width}px`,
          }}
        >
          <div
            className={styles.artboard}
            style={{
              height: `${artboardSize.height}px`,
              transform: `scale(${zoomScale})`,
              transformOrigin: 'top left',
              width: `${artboardSize.width}px`,
            }}
          >
            <div className={styles.artboardContent}>
              <div
                className={hasSlideBackground ? styles.artboardBackground : styles.artboardPaper}
                style={{
                  ...(slideBackgroundStyle ?? {}),
                  ...(imageBackground ? { isolation: 'isolate' as const } : {}),
                }}
              >
                {imageBackground ? (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      opacity: imageBackgroundOpacity,
                    }}
                  >
                    <div
                      className={styles.artboardBackgroundImage}
                      style={imageBackgroundLayerStyle}
                    />
                    {imageBackgroundTint ? (
                      <div
                        aria-hidden
                        className={styles.artboardBackgroundTint}
                        style={{
                          background: imageBackgroundTint.color,
                          opacity: imageBackgroundTint.opacity,
                        }}
                      />
                    ) : null}
                    {imageBackgroundVignetteCss ? (
                      <div
                        aria-hidden
                        className={styles.artboardBackgroundVignette}
                        style={{ background: imageBackgroundVignetteCss }}
                      />
                    ) : null}
                  </div>
                ) : null}
              </div>

              {slide.elements.map((element, index) => (
                <CanvasElementView
                  displaySrc={resolveElementDisplaySrc(element, assetUrlMap)}
                  element={element}
                  interactionDisabled
                  isSelected={false}
                  key={element.id}
                  showResizeHandles={false}
                  zoomScale={zoomScale}
                  onPointerDown={noopPointer}
                  onPointerMove={noopPointer}
                  onPointerUp={noopPointer}
                  onSelect={noopSelect}
                  zIndex={index + 1}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

        {showPager ? (
          <div className={`${styles.pager}${chromeVisible ? '' : ` ${styles.chromeHidden}`}`}>
            <button
              aria-label="Previous page"
              disabled={safeIndex <= 0}
              onClick={() =>
                setPageIndex((current) => clampSharePageIndex(current - 1, pageCount))
              }
              type="button"
            >
              <ChevronLeft size={18} />
            </button>
            <span className={styles.pageLabel}>
              {safeIndex + 1} / {pageCount}
            </span>
            <button
              aria-label="Next page"
              disabled={safeIndex >= pageCount - 1}
              onClick={() =>
                setPageIndex((current) => clampSharePageIndex(current + 1, pageCount))
              }
              type="button"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        ) : null}

        <div
          className={`${styles.zoomControls}${chromeVisible ? '' : ` ${styles.chromeHidden}`}`}
        >
          <button
            aria-label="Zoom out"
            disabled={!canZoomOut}
            onClick={() =>
              setZoomFactor((current) =>
                clampShareZoomFactor(current - SHARE_ZOOM_FACTOR_STEP, fitZoom),
              )
            }
            type="button"
          >
            <Minus size={18} />
          </button>
          <button
            aria-label="Zoom in"
            disabled={!canZoomIn}
            onClick={() =>
              setZoomFactor((current) =>
                clampShareZoomFactor(current + SHARE_ZOOM_FACTOR_STEP, fitZoom),
              )
            }
            type="button"
          >
            <Plus size={18} />
          </button>
        </div>
    </div>
  );
}
