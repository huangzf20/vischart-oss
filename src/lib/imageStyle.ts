import type { ChartBoxShadowPreset } from './chartBoxStyle';

/** Border chrome drawn around an image element (also clips the image corners). */
export type ImageBorderStyle = {
  color?: string;
  radius?: number;
  shadow?: ChartBoxShadowPreset;
  width?: number;
};

/** Visible region of the source image, normalized to 0…1 of its natural size. */
export type ImageCrop = {
  height: number;
  width: number;
  x: number;
  y: number;
};

export type ImageAdjustments = {
  /** 0…20 px of gaussian blur. */
  blur?: number;
  /** -100…100; 0 keeps the original exposure. */
  brightness?: number;
  /** -180…180 degrees of hue rotation. */
  hue?: number;
  /** -100 (grayscale) … 100 (boosted). */
  saturation?: number;
  /** -100 (cool/blue) … 100 (warm/orange). */
  temperature?: number;
};

/** Image-styling fields shared by the inspector, canvas view and export. */
export type ImageStyleSource = {
  adjustments?: ImageAdjustments;
  border?: ImageBorderStyle;
  crop?: ImageCrop;
  /** 0…1; omit / 1 keeps the image fully opaque. */
  opacity?: number;
  /** 0…100 darkening of the frame edges. */
  vignette?: number;
};

export const DEFAULT_IMAGE_BORDER_COLOR = '#ffffff';
export const IMAGE_BLUR_MAX = 20;
/** Transparent core of the vignette; lower = darkening reaches further in. */
export const IMAGE_VIGNETTE_INNER_STOP = 0.18;
export const IMAGE_VIGNETTE_MAX_ALPHA = 0.85;

const WARM_TINT = '#ff9b3d';
const COOL_TINT = '#3da5ff';
const MAX_TINT_OPACITY = 0.45;

export type ResolvedImageBorder = {
  color: string;
  radius: number;
  shadow: ChartBoxShadowPreset;
  width: number;
};

export type ResolvedImageAdjustments = Required<ImageAdjustments>;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function resolveImageBorder(source: ImageStyleSource): ResolvedImageBorder {
  const border = source.border ?? {};
  return {
    color: border.color ?? DEFAULT_IMAGE_BORDER_COLOR,
    radius: Math.max(0, readNumber(border.radius, 0)),
    shadow: border.shadow ?? 'none',
    width: Math.max(0, readNumber(border.width, 0)),
  };
}

export function resolveImageAdjustments(
  source: ImageStyleSource,
): ResolvedImageAdjustments {
  const adjustments = source.adjustments ?? {};
  return {
    blur: clamp(readNumber(adjustments.blur, 0), 0, IMAGE_BLUR_MAX),
    brightness: clamp(readNumber(adjustments.brightness, 0), -100, 100),
    hue: clamp(readNumber(adjustments.hue, 0), -180, 180),
    saturation: clamp(readNumber(adjustments.saturation, 0), -100, 100),
    temperature: clamp(readNumber(adjustments.temperature, 0), -100, 100),
  };
}

export function resolveImageVignette(source: ImageStyleSource): number {
  return clamp(readNumber(source.vignette, 0), 0, 100);
}

export function resolveImageOpacity(source: ImageStyleSource): number {
  return clamp(readNumber(source.opacity, 1), 0, 1);
}

/**
 * CSS/canvas `filter` string for brightness, saturation, hue and blur.
 * Temperature is a blended overlay instead, see `imageTemperatureTint`.
 */
export function imageAdjustmentsFilter(
  adjustments: ResolvedImageAdjustments,
): string | undefined {
  const parts: string[] = [];
  if (adjustments.brightness !== 0) {
    parts.push(`brightness(${(1 + adjustments.brightness / 100).toFixed(3)})`);
  }
  if (adjustments.saturation !== 0) {
    parts.push(`saturate(${(1 + adjustments.saturation / 100).toFixed(3)})`);
  }
  if (adjustments.hue !== 0) {
    parts.push(`hue-rotate(${adjustments.hue}deg)`);
  }
  if (adjustments.blur > 0) {
    parts.push(`blur(${adjustments.blur}px)`);
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

/**
 * Extra bleed around the image layer so blurred edges stay opaque inside the
 * clipped frame instead of fading out.
 */
export function imageBlurInset(adjustments: ResolvedImageAdjustments): number {
  return adjustments.blur > 0 ? Math.ceil(adjustments.blur * 2) : 0;
}

export function imageTemperatureTint(
  adjustments: ResolvedImageAdjustments,
): { color: string; opacity: number } | null {
  const temperature = adjustments.temperature;
  if (temperature === 0) {
    return null;
  }
  return {
    color: temperature > 0 ? WARM_TINT : COOL_TINT,
    opacity: (Math.abs(temperature) / 100) * MAX_TINT_OPACITY,
  };
}

export function imageVignetteAlpha(amount: number): number {
  return (clamp(amount, 0, 100) / 100) * IMAGE_VIGNETTE_MAX_ALPHA;
}

export function imageVignetteCss(amount: number): string | undefined {
  if (amount <= 0) {
    return undefined;
  }
  const alpha = imageVignetteAlpha(amount).toFixed(3);
  const innerStop = `${(IMAGE_VIGNETTE_INNER_STOP * 100).toFixed(0)}%`;
  return `radial-gradient(ellipse at center, rgba(0, 0, 0, 0) ${innerStop}, rgba(0, 0, 0, ${alpha}) 100%)`;
}

export function isFullImageCrop(crop: ImageCrop | undefined): boolean {
  if (!crop) {
    return true;
  }
  return (
    crop.x <= 0 && crop.y <= 0 && crop.width >= 1 && crop.height >= 1
  );
}

/** Clamp a crop into the source image and drop it when nothing is cropped away. */
export function normalizeImageCrop(
  crop: ImageCrop | undefined,
): ImageCrop | undefined {
  if (!crop) {
    return undefined;
  }
  const width = clamp(readNumber(crop.width, 1), 0.01, 1);
  const height = clamp(readNumber(crop.height, 1), 0.01, 1);
  const normalized: ImageCrop = {
    x: clamp(readNumber(crop.x, 0), 0, 1 - width),
    y: clamp(readNumber(crop.y, 0), 0, 1 - height),
    width,
    height,
  };
  return isFullImageCrop(normalized) ? undefined : normalized;
}

/** Crop that `background-size: cover` produces for an uncropped image. */
export function coverImageCrop(
  natural: { height: number; width: number },
  frame: { height: number; width: number },
): ImageCrop {
  if (natural.width <= 0 || natural.height <= 0 || frame.width <= 0 || frame.height <= 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }
  const scale = Math.max(frame.width / natural.width, frame.height / natural.height);
  const visibleWidth = Math.min(natural.width, frame.width / scale);
  const visibleHeight = Math.min(natural.height, frame.height / scale);
  return {
    x: (natural.width - visibleWidth) / 2 / natural.width,
    y: (natural.height - visibleHeight) / 2 / natural.height,
    width: visibleWidth / natural.width,
    height: visibleHeight / natural.height,
  };
}

/**
 * CSS background metrics that map `crop` exactly onto the element frame.
 * `inset` is the blur bleed applied to the image layer on every side.
 */
export function imageCropBackgroundLayout(
  crop: ImageCrop,
  frame: { height: number; width: number },
  inset = 0,
): { positionX: number; positionY: number; sizeHeight: number; sizeWidth: number } {
  const sizeWidth = frame.width / Math.max(crop.width, 0.0001);
  const sizeHeight = frame.height / Math.max(crop.height, 0.0001);
  return {
    positionX: inset - crop.x * sizeWidth,
    positionY: inset - crop.y * sizeHeight,
    sizeHeight,
    sizeWidth,
  };
}

/** Source rectangle (natural pixels) for `drawImage` when a crop is set. */
export function imageCropSourceRect(
  crop: ImageCrop,
  natural: { height: number; width: number },
): { height: number; width: number; x: number; y: number } {
  return {
    x: crop.x * natural.width,
    y: crop.y * natural.height,
    width: Math.max(1, crop.width * natural.width),
    height: Math.max(1, crop.height * natural.height),
  };
}

/** Decorative CSS gradient stored in `src` instead of a real bitmap. */
export function isGradientImageSrc(src: string): boolean {
  return src.startsWith('linear-gradient') || src.startsWith('radial-gradient');
}

/** Inline SVG data URL; scaled to fit instead of cropped. */
export function isSvgDataImageSrc(src: string): boolean {
  return src.startsWith('data:image/svg');
}

export function hasImageStyling(source: ImageStyleSource): boolean {
  const border = resolveImageBorder(source);
  const adjustments = resolveImageAdjustments(source);
  return (
    border.width > 0 ||
    border.radius > 0 ||
    border.shadow !== 'none' ||
    adjustments.blur > 0 ||
    adjustments.brightness !== 0 ||
    adjustments.hue !== 0 ||
    adjustments.saturation !== 0 ||
    adjustments.temperature !== 0 ||
    resolveImageOpacity(source) < 1 ||
    resolveImageVignette(source) > 0 ||
    !isFullImageCrop(source.crop)
  );
}
