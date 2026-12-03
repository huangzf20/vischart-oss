import type { Size } from './insertPosition';

export const CANVAS_MIN_ZOOM = 10;
export const CANVAS_MAX_ZOOM = 500;
/** Fill this fraction of the stage content area when auto-fitting. */
export const VIEWPORT_FIT_RATIO = 1;

type FitZoomOptions = {
  currentZoom?: number;
  maxZoom?: number;
  minZoom?: number;
  /** Keep current zoom when the artboard already fits the stage. */
  onlyIfOverflow?: boolean;
};

type StageLike = Pick<HTMLElement, 'clientHeight' | 'clientWidth'>;

/** Read the scrollable content box inside the stage (client box minus CSS padding). */
export function getStageContentArea(stage: HTMLElement): Size {
  const style = getComputedStyle(stage);
  const paddingLeft = Number.parseFloat(style.paddingLeft) || 0;
  const paddingRight = Number.parseFloat(style.paddingRight) || 0;
  const paddingTop = Number.parseFloat(style.paddingTop) || 0;
  const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;

  return {
    width: Math.max(0, stage.clientWidth - paddingLeft - paddingRight),
    height: Math.max(0, stage.clientHeight - paddingTop - paddingBottom),
  };
}

/**
 * Zoom-to-fit (object-fit: contain): scale so the artboard fills as much of the
 * viewport as possible while staying fully visible. The tighter axis wins.
 *
 *   scale = min(availableWidth / artboardWidth, availableHeight / artboardHeight)
 */
export function computeContainFitScale(artboard: Size, available: Size): number {
  if (available.width <= 0 || available.height <= 0 || artboard.width <= 0 || artboard.height <= 0) {
    return 1;
  }

  const targetWidth = available.width * VIEWPORT_FIT_RATIO;
  const targetHeight = available.height * VIEWPORT_FIT_RATIO;
  const widthScale = targetWidth / artboard.width;
  const heightScale = targetHeight / artboard.height;

  return Math.min(widthScale, heightScale);
}

/** Zoom percent for contain-fit inside the stage (may exceed 100% for small artboards). */
export function computeFitZoom(
  artboard: Size,
  stage: StageLike,
  options?: FitZoomOptions,
): number {
  const minZoom = options?.minZoom ?? CANVAS_MIN_ZOOM;
  const maxZoom = options?.maxZoom ?? CANVAS_MAX_ZOOM;
  const currentZoom = options?.currentZoom ?? 100;
  const available =
    'getComputedStyle' in globalThis && stage instanceof HTMLElement
      ? getStageContentArea(stage)
      : { width: stage.clientWidth, height: stage.clientHeight };

  if (available.width <= 0 || available.height <= 0) {
    return currentZoom;
  }

  const targetWidth = available.width * VIEWPORT_FIT_RATIO;
  const targetHeight = available.height * VIEWPORT_FIT_RATIO;

  if (options?.onlyIfOverflow) {
    const scaledWidth = artboard.width * (currentZoom / 100);
    const scaledHeight = artboard.height * (currentZoom / 100);
    if (scaledWidth <= targetWidth && scaledHeight <= targetHeight) {
      return currentZoom;
    }
  }

  const fitScale = computeContainFitScale(artboard, available);
  const zoom = Math.round(fitScale * 100);
  return Math.max(minZoom, Math.min(maxZoom, zoom));
}

export function centerStageOnArtboard(stage: HTMLElement) {
  stage.scrollLeft = Math.max(0, (stage.scrollWidth - stage.clientWidth) / 2);
  stage.scrollTop = Math.max(0, (stage.scrollHeight - stage.clientHeight) / 2);
}

export function scheduleStageCenter(stage: HTMLElement) {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      centerStageOnArtboard(stage);
    });
  });
}

/** Each share-page zoom click is this fraction of the current fit zoom. */
export const SHARE_ZOOM_FACTOR_STEP = 0.25;

/** Share zoom cannot go below "fit the whole artboard". */
export function clampShareZoomFactor(factor: number, fitZoom: number): number {
  const minFactor = 1;
  const maxFactor = CANVAS_MAX_ZOOM / Math.max(fitZoom, CANVAS_MIN_ZOOM);
  if (!Number.isFinite(factor)) {
    return minFactor;
  }
  return Math.min(maxFactor, Math.max(minFactor, Math.round(factor * 100) / 100));
}

export function shareDisplayZoom(fitZoom: number, factor: number): number {
  const clamped = clampShareZoomFactor(factor, fitZoom);
  return Math.max(CANVAS_MIN_ZOOM, Math.min(CANVAS_MAX_ZOOM, Math.round(fitZoom * clamped)));
}
