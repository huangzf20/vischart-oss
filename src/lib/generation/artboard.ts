import type { AiImageQuality } from '../aiImageOptions';
import type { ProjectType } from '../projectCatalog';

export type ArtboardSize = {
  height: number;
  width: number;
};

const POSTER_BASE_WIDTH = 720;
const DECK_BASE_WIDTH = 1155;

export function parseAspectRatio(aspectRatio: string): { height: number; width: number } | null {
  if (aspectRatio === 'auto') {
    return null;
  }

  const [widthPart, heightPart] = aspectRatio.split(':').map(Number);
  if (!widthPart || !heightPart) {
    return null;
  }

  return { width: widthPart, height: heightPart };
}

export function resolveArtboardSize(
  aspectRatio: string,
  projectType: ProjectType,
  explicitSize?: ArtboardSize | null,
): ArtboardSize {
  if (
    explicitSize &&
    Number.isFinite(explicitSize.width) &&
    Number.isFinite(explicitSize.height) &&
    explicitSize.width > 0 &&
    explicitSize.height > 0
  ) {
    return {
      width: Math.round(explicitSize.width),
      height: Math.round(explicitSize.height),
    };
  }

  const parsed = parseAspectRatio(aspectRatio);
  const baseWidth = projectType === 'presentation' ? DECK_BASE_WIDTH : POSTER_BASE_WIDTH;

  if (!parsed) {
    return projectType === 'presentation'
      ? { width: DECK_BASE_WIDTH, height: Math.round(DECK_BASE_WIDTH * (9 / 16)) }
      : { width: POSTER_BASE_WIDTH, height: 900 };
  }

  return {
    width: baseWidth,
    height: Math.round(baseWidth * (parsed.height / parsed.width)),
  };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

/** Reduce pixel size to a ratio label for prompts / image models. */
export function aspectRatioFromSize(width: number, height: number): string {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const divisor = gcd(w, h);
  return `${w / divisor}:${h / divisor}`;
}

export function aspectRatioLabel(aspectRatio: string, projectType: ProjectType): string {
  const parsed = parseAspectRatio(aspectRatio);
  if (!parsed) {
    return projectType === 'presentation' ? '16:9' : '4:5';
  }
  return aspectRatio;
}

/** Legacy discrete sizes for DALL·E / older GPT Image models. */
const OPENAI_IMAGE_SIZES: Record<string, string> = {
  '1:1': '1024x1024',
  '2:1': '1536x1024',
  '2:3': '1024x1536',
  '3:2': '1536x1024',
  '3:4': '1024x1536',
  '4:3': '1536x1024',
  '4:5': '1024x1536',
  '5:4': '1536x1024',
  '9:16': '1024x1536',
  '16:9': '1536x1024',
  '21:9': '1536x1024',
};

/**
 * gpt-image-2 accepts arbitrary WxH within these constraints
 * (@see https://developers.openai.com/api/docs/guides/image-generation).
 */
const GPT_IMAGE_2_MIN_AREA = 655_360;
const GPT_IMAGE_2_MAX_AREA = 8_294_400;
const GPT_IMAGE_2_MAX_EDGE = 3840;
const GPT_IMAGE_2_MIN_ASPECT = 1 / 3;
const GPT_IMAGE_2_MAX_ASPECT = 3;

const GPT_IMAGE_2_LONG_EDGE: Record<AiImageQuality, number> = {
  '1k': 1024,
  '2k': 2048,
  '4k': 3840,
};

function isGptImage2Model(model: string): boolean {
  return model.toLowerCase().includes('gpt-image-2');
}

function clampGptImage2AspectRatio(width: number, height: number): number {
  const ratio = width / height;
  if (ratio < GPT_IMAGE_2_MIN_ASPECT) {
    return GPT_IMAGE_2_MIN_ASPECT;
  }
  if (ratio > GPT_IMAGE_2_MAX_ASPECT) {
    return GPT_IMAGE_2_MAX_ASPECT;
  }
  return ratio;
}

/** Map UI 1K/2K/4K to a gpt-image-2 size string from the long-edge target. */
function resolveGptImage2Size(
  aspectRatio: string,
  quality: AiImageQuality = '1k',
): `${number}x${number}` {
  const parsed = parseAspectRatio(aspectRatio) ?? { width: 1, height: 1 };
  const ratio = clampGptImage2AspectRatio(parsed.width, parsed.height);
  const longEdge = GPT_IMAGE_2_LONG_EDGE[quality] ?? GPT_IMAGE_2_LONG_EDGE['1k'];

  let width: number;
  let height: number;
  if (ratio >= 1) {
    width = longEdge;
    height = width / ratio;
  } else {
    height = longEdge;
    width = height * ratio;
  }
  width = roundDownToMultiple(width, 16);
  height = roundDownToMultiple(height, 16);

  let area = width * height;
  if (area < GPT_IMAGE_2_MIN_AREA && area > 0) {
    const scale = Math.sqrt(GPT_IMAGE_2_MIN_AREA / area);
    width = Math.max(16, Math.ceil((width * scale) / 16) * 16);
    height = Math.max(16, Math.ceil((height * scale) / 16) * 16);
    area = width * height;
  }

  if (area > GPT_IMAGE_2_MAX_AREA || Math.max(width, height) > GPT_IMAGE_2_MAX_EDGE) {
    const scale = Math.min(
      GPT_IMAGE_2_MAX_EDGE / Math.max(width, height),
      Math.sqrt(GPT_IMAGE_2_MAX_AREA / Math.max(area, 1)),
    );
    width = roundDownToMultiple(width * scale, 16);
    height = roundDownToMultiple(height * scale, 16);
    area = width * height;
  }

  while (
    (area > GPT_IMAGE_2_MAX_AREA || Math.max(width, height) > GPT_IMAGE_2_MAX_EDGE) &&
    (width > 16 || height > 16)
  ) {
    if (width >= height && width > 16) {
      width -= 16;
    } else if (height > 16) {
      height -= 16;
    } else {
      break;
    }
    area = width * height;
  }

  return `${width}x${height}`;
}

/**
 * Blueprint size for a known artboard: the closest gpt-image-2-legal WxH that keeps the
 * artboard aspect ratio. Reconstruction maps blueprint fractions onto canvas pixels, so
 * any ratio drift here lands as misplaced frames on the canvas.
 */
export function resolveArtboardImageSize(
  artboard: ArtboardSize,
  quality: AiImageQuality = '1k',
): `${number}x${number}` {
  const width = Math.max(1, Math.round(artboard.width));
  const height = Math.max(1, Math.round(artboard.height));
  const target = clampGptImage2AspectRatio(width, height);
  const longEdgeTarget = GPT_IMAGE_2_LONG_EDGE[quality] ?? GPT_IMAGE_2_LONG_EDGE['1k'];

  let best: { height: number; score: number; width: number } | null = null;
  for (let candidateHeight = 16; candidateHeight <= GPT_IMAGE_2_MAX_EDGE; candidateHeight += 16) {
    const candidateWidth = Math.round((candidateHeight * target) / 16) * 16;
    if (candidateWidth < 16 || candidateWidth > GPT_IMAGE_2_MAX_EDGE) {
      continue;
    }
    const area = candidateWidth * candidateHeight;
    if (area < GPT_IMAGE_2_MIN_AREA || area > GPT_IMAGE_2_MAX_AREA) {
      continue;
    }
    const ratioError = Math.abs(candidateWidth / candidateHeight - target) / target;
    const longEdgeError =
      Math.abs(Math.max(candidateWidth, candidateHeight) - longEdgeTarget) / longEdgeTarget;
    // Ratio fidelity outranks hitting the quality tier exactly.
    const score = ratioError * 100 + longEdgeError;
    if (!best || score < best.score) {
      best = { height: candidateHeight, score, width: candidateWidth };
    }
  }

  if (!best) {
    return resolveGptImage2Size(aspectRatioFromSize(width, height), quality);
  }
  return `${best.width}x${best.height}`;
}

/** Recraft V4 / V4.1 / Utility (non-Pro) — ~1024px base. */
const RECRAFT_IMAGE_SIZES: Record<string, string> = {
  '1:1': '1024x1024',
  '2:1': '1536x768',
  '2:3': '832x1280',
  '3:2': '1280x832',
  '3:4': '896x1216',
  '4:3': '1216x896',
  '4:5': '896x1152',
  '5:4': '1152x896',
  '9:16': '768x1344',
  '16:9': '1344x768',
  '21:9': '1344x768',
};

/**
 * Recraft V4 Pro / V4.1 Pro / Utility Pro — ~2048px base.
 * Passing non-Pro sizes (e.g. 1024x1024) to Pro models returns Gateway 400 Bad Request.
 * @see https://www.recraft.ai/docs/api-reference/appendix
 */
const RECRAFT_PRO_IMAGE_SIZES: Record<string, string> = {
  '1:1': '2048x2048',
  '2:1': '3072x1536',
  '2:3': '1664x2560',
  '3:2': '2560x1664',
  '3:4': '1792x2432',
  '4:3': '2432x1792',
  '4:5': '1792x2304',
  '5:4': '2304x1792',
  '9:16': '1536x2688',
  '16:9': '2688x1536',
  '21:9': '2688x1536',
};

/**
 * Seedream 5.0 Pro — 1K and 2K tiers (the model caps at 2K, so 4K clamps to 2K).
 * Pixel area must stay in [1024², 2048²]; aspect ratio in [1/16, 16].
 * Preset sizes are multiples of 16 within those bounds.
 */
const SEEDREAM_MIN_ASPECT = 1 / 16;
const SEEDREAM_MAX_ASPECT = 16;
const SEEDREAM_MIN_AREA = 1024 * 1024;
const SEEDREAM_MAX_AREA = 2048 * 2048;
const SEEDREAM_1K_AREA = SEEDREAM_MIN_AREA;
const SEEDREAM_2K_AREA = SEEDREAM_MAX_AREA;

const SEEDREAM_2K_IMAGE_SIZES: Record<string, string> = {
  '1:1': '2048x2048',
  '2:1': '2880x1440',
  '2:3': '1664x2496',
  '3:2': '2496x1664',
  '3:4': '1728x2304',
  '4:3': '2304x1728',
  '4:5': '1792x2240',
  '5:4': '2240x1792',
  '9:16': '1440x2560',
  '16:9': '2560x1440',
  '21:9': '3024x1296',
};

function isRecraftProModel(model: string): boolean {
  const id = model.toLowerCase();
  return id.includes('recraft') && /(^|[-/])pro(\b|$)/.test(id);
}

function isSeedreamModel(model: string): boolean {
  return model.toLowerCase().includes('seedream');
}

function clampSeedreamAspectRatio(width: number, height: number): number {
  const ratio = width / height;
  if (ratio < SEEDREAM_MIN_ASPECT) {
    return SEEDREAM_MIN_ASPECT;
  }
  if (ratio > SEEDREAM_MAX_ASPECT) {
    return SEEDREAM_MAX_ASPECT;
  }
  return ratio;
}

function roundDownToMultiple(value: number, multiple: number): number {
  return Math.max(multiple, Math.floor(value / multiple) * multiple);
}

/** Build a Seedream WxH for the given tier area that respects area + aspect-ratio limits. */
function resolveSeedreamImageSize(
  aspectRatio: string,
  tierArea: number = SEEDREAM_2K_AREA,
): `${number}x${number}` {
  if (tierArea === SEEDREAM_2K_AREA) {
    const preset = SEEDREAM_2K_IMAGE_SIZES[aspectRatio];
    if (preset) {
      return preset as `${number}x${number}`;
    }
  }

  const parsed = parseAspectRatio(aspectRatio) ?? { width: 1, height: 1 };
  const ratio = clampSeedreamAspectRatio(parsed.width, parsed.height);

  let width = Math.round(Math.sqrt(tierArea * ratio));
  let height = Math.round(Math.sqrt(tierArea / ratio));
  width = roundDownToMultiple(width, 16);
  height = roundDownToMultiple(height, 16);

  let area = width * height;
  if (area > SEEDREAM_MAX_AREA) {
    const scale = Math.sqrt(SEEDREAM_MAX_AREA / area);
    width = roundDownToMultiple(width * scale, 16);
    height = roundDownToMultiple(height * scale, 16);
    area = width * height;
  }
  if (area < SEEDREAM_MIN_AREA) {
    const scale = Math.sqrt(SEEDREAM_MIN_AREA / Math.max(area, 1));
    width = Math.max(16, Math.ceil((width * scale) / 16) * 16);
    height = Math.max(16, Math.ceil((height * scale) / 16) * 16);
    while (width * height > SEEDREAM_MAX_AREA) {
      if (width >= height && width > 16) {
        width -= 16;
      } else if (height > 16) {
        height -= 16;
      } else {
        break;
      }
    }
  }

  return `${width}x${height}`;
}

export function nearestSupportedAspectRatio(width: number, height: number): string {
  const target = width / Math.max(height, 1);
  let best = '1:1';
  let bestDiff = Number.POSITIVE_INFINITY;

  for (const ratio of Object.keys(OPENAI_IMAGE_SIZES)) {
    const [w, h] = ratio.split(':').map(Number);
    if (!w || !h) {
      continue;
    }
    const diff = Math.abs(w / h - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = ratio;
    }
  }

  return best;
}

export function resolveImageSize(
  aspectRatio: string,
  model: string,
  projectType: ProjectType,
  quality?: AiImageQuality,
): `${number}x${number}` {
  const ratio = aspectRatioLabel(aspectRatio, projectType);
  if (isSeedreamModel(model)) {
    // Seedream 5.0 Pro caps at the 2K tier, so 4K requests clamp down to 2K.
    return resolveSeedreamImageSize(ratio, quality === '1k' ? SEEDREAM_1K_AREA : SEEDREAM_2K_AREA);
  }
  if (isGptImage2Model(model)) {
    return resolveGptImage2Size(ratio, quality ?? '1k');
  }
  if (model.includes('gpt-image') || model.includes('dall-e')) {
    // Older GPT Image / DALL·E: discrete sizes only; quality does not change WxH.
    return (OPENAI_IMAGE_SIZES[ratio] ?? '1024x1024') as `${number}x${number}`;
  }
  if (isRecraftProModel(model)) {
    return (RECRAFT_PRO_IMAGE_SIZES[ratio] ?? '2048x2048') as `${number}x${number}`;
  }
  if (model.toLowerCase().includes('recraft')) {
    return (RECRAFT_IMAGE_SIZES[ratio] ?? '1024x1024') as `${number}x${number}`;
  }
  // Gemini and other chat-image models don't take WxH; return a preview-only size.
  return (OPENAI_IMAGE_SIZES[ratio] ?? '1024x1024') as `${number}x${number}`;
}

export function parseImageSizeLabel(
  size: string,
): { height: number; width: number } | null {
  const match = /^(\d+)x(\d+)$/.exec(size.trim());
  if (!match) {
    return null;
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!width || !height) {
    return null;
  }
  return { width, height };
}

/**
 * Gemini image models accept aspectRatio + 1K/2K/4K tiers only — not explicit WxH.
 * gpt-image-2 accepts arbitrary WxH within documented constraints; older GPT Image /
 * DALL·E / Recraft use discrete `size` presets via generateImage.
 */
export function modelSupportsExplicitImageSize(model: string): boolean {
  const id = model.toLowerCase();
  if (id.includes('gemini')) {
    return false;
  }
  return id.includes('gpt-image') || id.includes('dall-e') || id.includes('recraft') || id.includes('seedream');
}

export type SupportedImageSizeOption = {
  aspectRatio: string;
  height: number;
  label: string;
  width: number;
};

const SIZE_PREVIEW_RATIOS = [
  '1:1',
  '2:1',
  '3:2',
  '2:3',
  '4:3',
  '3:4',
  '5:4',
  '4:5',
  '16:9',
  '9:16',
  '21:9',
] as const;

/** Unique pixel sizes the model will actually accept (for custom-size UI). */
export function listSupportedImageSizes(
  model: string,
  quality?: AiImageQuality,
): SupportedImageSizeOption[] {
  const seen = new Set<string>();
  const options: SupportedImageSizeOption[] = [];
  for (const aspectRatio of SIZE_PREVIEW_RATIOS) {
    const size = resolveImageSize(aspectRatio, model, 'poster', quality);
    if (seen.has(size)) {
      continue;
    }
    const parsed = parseImageSizeLabel(size);
    if (!parsed) {
      continue;
    }
    seen.add(size);
    options.push({
      aspectRatio,
      width: parsed.width,
      height: parsed.height,
      label: `${parsed.width}×${parsed.height}`,
    });
  }
  return options;
}

export function isSupportedImageSize(
  width: number,
  height: number,
  model: string,
  quality?: AiImageQuality,
): boolean {
  return listSupportedImageSizes(model, quality).some(
    (option) => option.width === width && option.height === height,
  );
}

/** Snap arbitrary pixels to the nearest supported size for the model. */
export function nearestSupportedImageSize(
  width: number,
  height: number,
  model: string,
  quality?: AiImageQuality,
): SupportedImageSizeOption {
  const options = listSupportedImageSizes(model, quality);
  const target = width / Math.max(height, 1);
  let best = options[0] ?? {
    aspectRatio: '1:1',
    width: 1024,
    height: 1024,
    label: '1024×1024',
  };
  let bestScore = Number.POSITIVE_INFINITY;
  for (const option of options) {
    const ratioDiff = Math.abs(option.width / option.height - target);
    const areaDiff =
      Math.abs(option.width * option.height - width * height) /
      Math.max(width * height, 1);
    const score = ratioDiff * 2 + areaDiff;
    if (score < bestScore) {
      bestScore = score;
      best = option;
    }
  }
  return best;
}
