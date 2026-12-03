import type { CSSProperties } from 'react';
import type { BackgroundImage } from './canvasModel';
import {
  imageAdjustmentsFilter,
  imageBlurInset,
  resolveImageAdjustments,
  type ImageAdjustments,
} from './imageStyle';

export const BACKGROUND_SCALE_MIN = 0.1;
export const BACKGROUND_SCALE_MAX = 5;
/** Default zoom when the field is missing or after reset. */
export const BACKGROUND_SCALE_DEFAULT = 1;
export const BACKGROUND_OFFSET_MIN = -1;
export const BACKGROUND_OFFSET_MAX = 1;

export type BackgroundFit = 'contain' | 'cover';

export type BackgroundTransform = {
  fit: BackgroundFit;
  offsetX: number;
  offsetY: number;
  scale: number;
};

export type Size = {
  height: number;
  width: number;
};

export type Rect = {
  height: number;
  width: number;
  x: number;
  y: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Resolve transform fields with defaults and clamps. Missing → cover / 1 / centered. */
export function normalizeBackgroundTransform(
  input?: Partial<BackgroundTransform> | null,
): BackgroundTransform {
  const scaleRaw = input?.scale;
  const offsetXRaw = input?.offsetX;
  const offsetYRaw = input?.offsetY;

  return {
    fit: input?.fit === 'contain' ? 'contain' : 'cover',
    scale: clamp(
      typeof scaleRaw === 'number' && Number.isFinite(scaleRaw)
        ? scaleRaw
        : BACKGROUND_SCALE_DEFAULT,
      BACKGROUND_SCALE_MIN,
      BACKGROUND_SCALE_MAX,
    ),
    offsetX: clamp(
      typeof offsetXRaw === 'number' && Number.isFinite(offsetXRaw)
        ? offsetXRaw
        : 0,
      BACKGROUND_OFFSET_MIN,
      BACKGROUND_OFFSET_MAX,
    ),
    offsetY: clamp(
      typeof offsetYRaw === 'number' && Number.isFinite(offsetYRaw)
        ? offsetYRaw
        : 0,
      BACKGROUND_OFFSET_MIN,
      BACKGROUND_OFFSET_MAX,
    ),
  };
}

/**
 * Draw rect for an image background inside the artboard.
 * offset -1 / +1 moves the image fully outside on that axis (left/right or top/bottom).
 */
export function computeBackgroundDrawRect(
  artboard: Size,
  image: Size,
  transform: Partial<BackgroundTransform> = {},
): Rect {
  const { fit, scale, offsetX, offsetY } = normalizeBackgroundTransform(transform);

  if (image.width <= 0 || image.height <= 0 || artboard.width <= 0 || artboard.height <= 0) {
    return { x: 0, y: 0, width: Math.max(0, artboard.width), height: Math.max(0, artboard.height) };
  }

  const baseScale =
    fit === 'contain'
      ? Math.min(artboard.width / image.width, artboard.height / image.height)
      : Math.max(artboard.width / image.width, artboard.height / image.height);

  const drawWidth = image.width * baseScale * scale;
  const drawHeight = image.height * baseScale * scale;

  const centerX = (artboard.width - drawWidth) / 2;
  const centerY = (artboard.height - drawHeight) / 2;
  // Full travel: centered → fully outside either side.
  const travelX = (artboard.width + drawWidth) / 2;
  const travelY = (artboard.height + drawHeight) / 2;

  return {
    x: centerX + offsetX * travelX,
    y: centerY + offsetY * travelY,
    width: drawWidth,
    height: drawHeight,
  };
}

/** @deprecated Use BackgroundImage */
export type ImageSlideBackground = BackgroundImage;

/** Reset scale/offsets to defaults; keep src, fit and adjustments. */
export function resetBackgroundTransform(background: BackgroundImage): BackgroundImage {
  return {
    src: background.src,
    fit: background.fit === 'contain' ? 'contain' : 'cover',
    scale: BACKGROUND_SCALE_DEFAULT,
    offsetX: 0,
    offsetY: 0,
    ...(background.adjustments ? { adjustments: background.adjustments } : {}),
    ...(background.vignette != null ? { vignette: background.vignette } : {}),
  };
}

/**
 * Properties-panel thumbnail: keep fit, ignore pan/zoom so the preview box
 * doesn't resize when the Zoom slider moves (which jumps the scroll position).
 */
export function backgroundInspectorPreviewTransform(
  background: Pick<BackgroundImage, 'fit'>,
): BackgroundTransform {
  return normalizeBackgroundTransform({
    fit: background.fit,
    scale: BACKGROUND_SCALE_DEFAULT,
    offsetX: 0,
    offsetY: 0,
  });
}

/** Absolute layer style so the image can sit partially/fully outside the clipped artboard. */
export function backgroundImageLayerStyle(
  artboard: Size,
  image: Size,
  src: string,
  transform: Partial<BackgroundTransform> = {},
  options?: {
    adjustments?: ImageAdjustments;
    unit?: 'percent' | 'px';
  },
): CSSProperties {
  const rect = computeBackgroundDrawRect(artboard, image, transform);
  const adjustments = resolveImageAdjustments({ adjustments: options?.adjustments });
  const bleed = imageBlurInset(adjustments);
  const filter = imageAdjustmentsFilter(adjustments);
  const unit = options?.unit ?? 'px';
  const left = rect.x - bleed;
  const top = rect.y - bleed;
  const width = rect.width + bleed * 2;
  const height = rect.height + bleed * 2;
  const box =
    unit === 'percent' && artboard.width > 0 && artboard.height > 0
      ? {
          left: `${(left / artboard.width) * 100}%`,
          top: `${(top / artboard.height) * 100}%`,
          width: `${(width / artboard.width) * 100}%`,
          height: `${(height / artboard.height) * 100}%`,
        }
      : {
          left,
          top,
          width,
          height,
        };

  return {
    position: 'absolute',
    ...box,
    backgroundImage: `url("${src}")`,
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
    backgroundSize: '100% 100%',
    ...(filter ? { filter } : {}),
  };
}
