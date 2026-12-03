import { Heart, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasElementView } from '../canvas/CanvasElementView';
import { useCanvasFonts } from '../../hooks/useCanvasFonts';
import { useImageNaturalSize } from '../../hooks/useImageNaturalSize';
import { useSlideThumbnails } from '../../hooks/useSlideThumbnails';
import { backgroundImageLayerStyle } from '../../lib/backgroundTransform';
import {
  getSlideBackgroundStyle,
  normalizeCanvasDocument,
  resolveDocumentArtboard,
  type CanvasDocument,
} from '../../lib/canvasModel';
import { computeFitZoom } from '../../lib/canvasViewport';
import {
  imageAdjustmentsFilter,
  imageTemperatureTint,
  imageVignetteCss,
  resolveImageAdjustments,
  resolveImageOpacity,
  resolveImageVignette,
} from '../../lib/imageStyle';
import {
  fetchPlazaTemplateDocument,
  type PlazaTemplateCard,
  type PlazaTemplateDocumentPayload,
} from '../../lib/plazaTemplatesClient';
import { clampSharePageIndex, shouldShowSharePager } from '../../lib/sharedCanvasPager';
import { resolveDisplaySrc, resolveElementDisplaySrc } from '../../lib/userAssets';
import styles from './TemplateGallery.module.css';

/**
 * Full-bleed read-only canvas preview for a plaza template.
 * Author: Mike
 */

type TemplatePreviewModalProps = {
  busy?: boolean;
  likeBusy?: boolean;
  onClose: () => void;
  onToggleLike?: (template: PlazaTemplateCard) => void;
  onUse: (template: PlazaTemplateCard, payload: PlazaTemplateDocumentPayload) => void;
  template: PlazaTemplateCard;
  /** Primary action label (Compose: Use template; Canvas: Apply to canvas). */
  useLabel?: string;
};

const FALLBACK_ARTBOARD = { width: 960, height: 540 };
const EMPTY_DOCUMENT: CanvasDocument = {
  activeSlideId: '',
  selectedElementIds: [],
  slides: [],
};

const noopPointer = () => {};
const noopSelect = () => {};

export function TemplatePreviewModal({
  busy = false,
  likeBusy = false,
  onClose,
  onToggleLike,
  onUse,
  template,
  useLabel = 'Use template',
}: TemplatePreviewModalProps) {
  const [payload, setPayload] = useState<PlazaTemplateDocumentPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    globalThis.document.addEventListener('keydown', handleKeyDown);
    return () => globalThis.document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPayload(null);
    setPageIndex(0);

    void (async () => {
      try {
        const next = await fetchPlazaTemplateDocument(template.id);
        if (cancelled) {
          return;
        }
        setPayload({
          ...next,
          document: normalizeCanvasDocument(next.document),
        });
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : 'Could not load template preview.',
          );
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
  }, [template.id]);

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
  const zoomScale = zoom / 100;
  const scaledArtboardSize = {
    height: Math.round(artboardSize.height * zoomScale),
    width: Math.round(artboardSize.width * zoomScale),
  };

  const showPageStrip = shouldShowSharePager(pageCount);
  const slideThumbnails = useSlideThumbnails(
    canvasDocument ?? EMPTY_DOCUMENT,
    artboardSize,
    Boolean(canvasDocument) && showPageStrip,
  );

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

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !canvasDocument) {
      return;
    }

    const fit = () => {
      setZoom(computeFitZoom(artboardSize, stage));
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [artboardSize.height, artboardSize.width, canvasDocument, safeIndex]);

  useEffect(() => {
    if (!showPageStrip) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        setPageIndex((current) => clampSharePageIndex(current - 1, pageCount));
      } else if (event.key === 'ArrowRight') {
        setPageIndex((current) => clampSharePageIndex(current + 1, pageCount));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageCount, showPageStrip]);

  return (
    <div
      className={styles.modalBackdrop}
      onClick={onClose}
      role="presentation"
    >
      <section
        aria-label={`Preview ${template.title}`}
        aria-modal="true"
        className={styles.previewModal}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className={styles.previewToolbar}>
          <div className={styles.previewTitleRow}>
            {onToggleLike ? (
              <button
                aria-busy={likeBusy || undefined}
                aria-label={template.likedByMe ? 'Unlike template' : 'Like template'}
                aria-pressed={template.likedByMe}
                className={`${styles.previewLike}${
                  template.likedByMe ? ` ${styles.previewLikeActive}` : ''
                }`}
                onClick={() => {
                  if (!likeBusy) {
                    onToggleLike(template);
                  }
                }}
                type="button"
              >
                <Heart
                  aria-hidden="true"
                  fill={template.likedByMe ? 'currentColor' : 'none'}
                  size={15}
                />
                <span>{template.likeCount}</span>
              </button>
            ) : null}
            <h2 className={styles.previewTitle}>{template.title}</h2>
            {template.authorName ? (
              <span className={styles.previewAuthor}>by {template.authorName}</span>
            ) : null}
          </div>
          <div className={styles.previewActions}>
            <button
              className={styles.previewUse}
              disabled={busy || loading || !payload}
              onClick={() => {
                if (payload) {
                  onUse(template, payload);
                }
              }}
              type="button"
            >
              <Wand2 size={15} />
              {busy ? (useLabel === 'Use template' ? 'Opening…' : 'Applying…') : useLabel}
            </button>
            <button
              aria-label="Close template preview"
              className={styles.previewClose}
              onClick={onClose}
              type="button"
            >
              <X size={16} />
            </button>
          </div>
        </header>

        <div className={styles.previewStage} ref={stageRef}>
          {loading || !fontsReady ? (
            <p className={styles.previewStatus}>Loading preview…</p>
          ) : error || !canvasDocument || !slide || !payload ? (
            <p className={styles.previewStatus}>{error ?? 'Preview unavailable.'}</p>
          ) : (
            <div
              className={styles.previewScaleFrame}
              style={{
                height: `${scaledArtboardSize.height}px`,
                width: `${scaledArtboardSize.width}px`,
              }}
            >
              <div
                className={styles.previewArtboard}
                style={{
                  height: `${artboardSize.height}px`,
                  transform: `scale(${zoomScale})`,
                  transformOrigin: 'top left',
                  width: `${artboardSize.width}px`,
                }}
              >
                <div className={styles.previewArtboardContent}>
                  <div
                    className={
                      hasSlideBackground
                        ? styles.previewArtboardBackground
                        : styles.previewArtboardPaper
                    }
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
                          className={styles.previewArtboardBackgroundImage}
                          style={imageBackgroundLayerStyle}
                        />
                        {imageBackgroundTint ? (
                          <div
                            aria-hidden
                            className={styles.previewArtboardTint}
                            style={{
                              background: imageBackgroundTint.color,
                              opacity: imageBackgroundTint.opacity,
                            }}
                          />
                        ) : null}
                        {imageBackgroundVignetteCss ? (
                          <div
                            aria-hidden
                            className={styles.previewArtboardVignette}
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
          )}
        </div>

        {showPageStrip && canvasDocument ? (
          <div aria-label="Pages" className={styles.previewPageStrip} role="tablist">
            {canvasDocument.slides.map((entry, index) => {
              const thumb = slideThumbnails[entry.id];
              const active = index === safeIndex;
              return (
                <button
                  aria-label={`Page ${index + 1}`}
                  aria-selected={active}
                  className={`${styles.previewPageThumb}${active ? ` ${styles.previewPageThumbActive}` : ''}`}
                  key={entry.id}
                  onClick={() => setPageIndex(index)}
                  role="tab"
                  type="button"
                >
                  {thumb ? (
                    <img alt="" draggable={false} src={thumb} />
                  ) : (
                    <span>{index + 1}</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>
    </div>
  );
}
