import { AI_IMAGE_ASPECT_RATIOS, isAiImageAspectRatio } from './aiImageOptions';
import { AI_PROMPT_OPTIMIZE_MIN_CHARS } from './aiPromptOptimize';
import { AI_THEME_COLOR_MAX } from './aiThemeColors';

/** Shared contracts for dedicated SVG image models. Author: Mike */
export const AI_SVG_MAX_PROMPT_CHARS = 3000;

export type AiSvgModelOption = {
  description: string;
  label: string;
  value: AiSvgModel;
};

export type AiSvgModel =
  | 'quiverai/arrow-1.1'
  | 'recraft/recraft-v4.1'
  | 'recraft/recraft-v4.1-pro';

export function isRecraftSvgModel(model: AiSvgModel): boolean {
  return model === 'recraft/recraft-v4.1' || model === 'recraft/recraft-v4.1-pro';
}

export const AI_SVG_MODELS: AiSvgModelOption[] = [
  {
    label: 'Arrow 1.1',
    description: 'Dedicated SVG model; clean editable primitives',
    value: 'quiverai/arrow-1.1',
  },
  {
    label: 'Recraft V4.1 Pro',
    description: 'Design-grade vector illustrations',
    value: 'recraft/recraft-v4.1-pro',
  },
];

export const DEFAULT_AI_SVG_MODEL: AiSvgModel = 'quiverai/arrow-1.1';

export const AI_SVG_ASSET_TYPES = ['icon', 'illustration'] as const;
export const AI_SVG_STYLES = [
  'auto',
  'minimal',
  'outline',
  'filled',
  'geometric',
  'flat',
  'editorial',
  'organic',
] as const;

export type AiSvgAssetType = (typeof AI_SVG_ASSET_TYPES)[number];
export type AiSvgStyle = (typeof AI_SVG_STYLES)[number];

export type AiSvgGenerationInput = {
  aspectRatio: string;
  assetType: AiSvgAssetType;
  brandColors?: string[];
  model: AiSvgModel;
  prompt: string;
  style: AiSvgStyle;
};

export type ParseAiSvgGenerationBodyResult =
  | { ok: true; value: AiSvgGenerationInput }
  | { ok: false; code: string; message: string; status: number };

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Recraft publishes a fixed aspect table per model and has no 21:9 entry, so the
 * UI must not offer it. Arrow takes no size input at all — its ratio is expressed
 * in the prompt, so every UI ratio stays available.
 */
const RECRAFT_UNSUPPORTED_RATIOS = new Set(['21:9']);

export function isAiSvgModel(value: string): value is AiSvgModel {
  return AI_SVG_MODELS.some((option) => option.value === value);
}

export function aspectRatiosForSvgModel(model: AiSvgModel): string[] {
  if (isRecraftSvgModel(model)) {
    return AI_IMAGE_ASPECT_RATIOS.filter((ratio) => !RECRAFT_UNSUPPORTED_RATIOS.has(ratio));
  }
  return [...AI_IMAGE_ASPECT_RATIOS];
}

/** The aspect ratio to send as a request parameter, when the model accepts one. */
export function svgAspectRatioParam(
  model: AiSvgModel,
  aspectRatio: string,
): `${number}:${number}` | undefined {
  if (!isRecraftSvgModel(model)) {
    return undefined;
  }
  return aspectRatio as `${number}:${number}`;
}

/**
 * Recraft returns SVG from the same raster model id when asked for the vector
 * style (see the recraft-svg-gateway rule). Arrow is SVG-only and takes no
 * provider options on AI Gateway.
 */
export function providerOptionsForSvgModel(
  model: AiSvgModel,
): { recraft: { style: string } } | undefined {
  if (isRecraftSvgModel(model)) {
    return { recraft: { style: 'vector_illustration' } };
  }
  return undefined;
}

function normalizeHexColor(value: string): string {
  const upper = value.toUpperCase();
  if (upper.length === 4) {
    return `#${upper[1]}${upper[1]}${upper[2]}${upper[2]}${upper[3]}${upper[3]}`;
  }
  return upper;
}

function invalid(message: string): ParseAiSvgGenerationBodyResult {
  return { ok: false, code: 'INVALID_INPUT', message, status: 400 };
}

export function parseAiSvgGenerationBody(body: unknown): ParseAiSvgGenerationBodyResult {
  const record =
    body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const prompt = typeof record?.prompt === 'string' ? record.prompt.trim() : '';
  if (prompt.length < AI_PROMPT_OPTIMIZE_MIN_CHARS) {
    return {
      ok: false,
      code: 'INVALID_PROMPT',
      message: `Prompt must be at least ${AI_PROMPT_OPTIMIZE_MIN_CHARS} characters.`,
      status: 400,
    };
  }
  if (prompt.length > AI_SVG_MAX_PROMPT_CHARS) {
    return {
      ok: false,
      code: 'PROMPT_TOO_LONG',
      message: `Prompt must be ${AI_SVG_MAX_PROMPT_CHARS} characters or fewer.`,
      status: 400,
    };
  }

  const model = record?.model ?? DEFAULT_AI_SVG_MODEL;
  if (typeof model !== 'string' || !isAiSvgModel(model)) {
    return invalid('SVG model is invalid.');
  }

  const assetType = record?.assetType ?? 'icon';
  const style = record?.style ?? 'auto';
  if (!AI_SVG_ASSET_TYPES.includes(assetType as AiSvgAssetType)) {
    return invalid('Asset type must be icon or illustration.');
  }
  if (!AI_SVG_STYLES.includes(style as AiSvgStyle)) {
    return invalid('SVG style is invalid.');
  }

  const requestedRatio =
    typeof record?.aspectRatio === 'string' ? record.aspectRatio : '1:1';
  const aspectRatio = assetType === 'icon' ? '1:1' : requestedRatio;
  if (!isAiImageAspectRatio(aspectRatio) || !aspectRatiosForSvgModel(model).includes(aspectRatio)) {
    return invalid('Aspect ratio is invalid.');
  }

  let brandColors: string[] | undefined;
  if (record?.brandColors !== undefined) {
    if (!Array.isArray(record.brandColors) || record.brandColors.length > AI_THEME_COLOR_MAX) {
      return invalid(`Theme colors must contain at most ${AI_THEME_COLOR_MAX} colors.`);
    }
    if (
      !record.brandColors.every(
        (color): color is string => typeof color === 'string' && HEX_COLOR.test(color),
      )
    ) {
      return invalid('Brand colors must be hexadecimal colors.');
    }
    brandColors = record.brandColors.map(normalizeHexColor);
  }

  return {
    ok: true,
    value: {
      prompt,
      model,
      assetType: assetType as AiSvgAssetType,
      style: style as AiSvgStyle,
      aspectRatio,
      ...(brandColors?.length ? { brandColors } : {}),
    },
  };
}

const ASSET_TYPE_FRAGMENT: Record<AiSvgAssetType, string> = {
  icon: 'a single scalable vector icon, centered with generous padding and legible at small sizes',
  illustration: 'a vector illustration with a clear focal point and generous negative space',
};

const STYLE_FRAGMENT: Record<AiSvgStyle, string> = {
  auto: '',
  minimal: 'minimal, only the essential shapes',
  outline: 'outline style with consistent stroke width, caps and joins',
  filled: 'solid filled shapes without outlines',
  geometric: 'geometric construction with precise angles and consistent radii',
  flat: 'flat vector style, no gradients or shadows',
  editorial: 'editorial illustration style with expressive, confident shapes',
  organic: 'organic style with soft hand-drawn curves',
};

/** Single natural-language prompt for the dedicated SVG models. Author: Mike */
export function buildAiSvgPrompt(input: AiSvgGenerationInput): string {
  const lines = [
    `Design ${ASSET_TYPE_FRAGMENT[input.assetType]}: ${input.prompt}`,
  ];

  const style = STYLE_FRAGMENT[input.style];
  if (style) {
    lines.push(`Style: ${style}.`);
  }
  if (input.brandColors?.length) {
    lines.push(`Palette: use only ${input.brandColors.join(', ')}.`);
  }
  lines.push(`Composition: ${input.aspectRatio} canvas, transparent background.`);
  lines.push('No text, lettering, numbers or watermarks.');

  return lines.join('\n');
}
