/**
 * Shared options and prompt builders for the canvas AI image panel
 * (generation + editing). Used by both the client UI and the server route.
 * Author: Mike
 */

export type AiImageQuality = '1k' | '2k' | '4k';

export type AiImageModelOption = {
  label: string;
  description: string;
  value: string;
};

export const AI_IMAGE_MODELS: AiImageModelOption[] = [
  {
    label: 'Gemini Image 3.1',
    description: 'Aesthetics & portraits',
    value: 'google/gemini-3.1-flash-image',
  },
  {
    label: 'GPT Image 2',
    description: 'Controllable & stable',
    value: 'openai/gpt-image-2',
  },
  {
    label: 'Recraft V4.1 Pro',
    description: 'Print-ready quality; transparent PNG',
    value: 'recraft/recraft-v4.1-pro',
  },
];

export const DEFAULT_AI_IMAGE_MODEL = 'openai/gpt-image-2';

/** Model used for enhance / restyle (and freeform) edits. */
export const AI_IMAGE_EDIT_MODEL = 'openai/gpt-image-2';

/**
 * Expand uses Gemini because GPT Image only has 1024² / 1536×1024 / 1024×1536,
 * so UI ratios like 21:9 would silently collapse to 3:2.
 */
export const AI_IMAGE_EXPAND_MODEL = 'google/gemini-3.1-flash-image';

/** Recraft V4.1 standard (~1MP) — used when Quality is 1K. */
export const AI_IMAGE_RECRAFT_STANDARD_MODEL = 'recraft/recraft-v4.1';

/** Recraft V4.1 Pro (~4MP) — used when Quality is 2K or 4K. */
export const AI_IMAGE_RECRAFT_PRO_MODEL = 'recraft/recraft-v4.1-pro';

export function isAiImageModel(value: string): boolean {
  return (
    AI_IMAGE_MODELS.some((model) => model.value === value) ||
    // Accept the standard Recraft id so Quality=1K remaps / older clients still validate.
    value === AI_IMAGE_RECRAFT_STANDARD_MODEL
  );
}

/**
 * Recraft has no continuous 1K/2K/4K size API — standard and Pro are separate
 * Gateway models with fixed discrete size tables. Map UI Quality to the model
 * that accepts that tier (4K clamps to Pro).
 */
export function resolveAiImageModelForQuality(
  model: string,
  quality: AiImageQuality | undefined,
): string {
  if (!model.toLowerCase().includes('recraft')) {
    return model;
  }
  if (quality === '1k') {
    return AI_IMAGE_RECRAFT_STANDARD_MODEL;
  }
  // Default / 2k / 4k → Pro (~2048 base). Omit quality → Pro to match the UI model.
  return AI_IMAGE_RECRAFT_PRO_MODEL;
}

export type AiImageStyleOption = {
  label: string;
  value: string;
  promptFragment: string;
};

export const AI_IMAGE_STYLES: AiImageStyleOption[] = [
  { label: 'Auto', value: 'auto', promptFragment: '' },
  { label: 'Photorealistic', value: 'photorealistic', promptFragment: 'photorealistic, natural lighting, rich detail' },
  { label: 'Illustration', value: 'illustration', promptFragment: 'hand-drawn illustration style' },
  { label: 'Anime', value: 'anime', promptFragment: 'anime art style' },
  { label: 'Watercolor', value: 'watercolor', promptFragment: 'soft watercolor painting style' },
  { label: 'Oil Painting', value: 'oil-painting', promptFragment: 'classical oil painting style' },
  { label: '3D Render', value: '3d-render', promptFragment: 'polished 3D render, soft studio lighting' },
  { label: 'Flat Design', value: 'flat-design', promptFragment: 'flat design, minimal vector shapes' },
  { label: 'Pixel Art', value: 'pixel-art', promptFragment: 'retro pixel art style' },
  { label: 'Cyberpunk', value: 'cyberpunk', promptFragment: 'cyberpunk style, neon lights, futuristic' },
];

export function aiImageStyleFragment(style: string | undefined): string {
  if (!style) {
    return '';
  }
  return AI_IMAGE_STYLES.find((option) => option.value === style)?.promptFragment ?? '';
}

export const AI_IMAGE_QUALITIES: Array<{ label: string; value: AiImageQuality }> = [
  { label: '1K', value: '1k' },
  { label: '2K', value: '2k' },
  { label: '4K', value: '4k' },
];

export const DEFAULT_AI_IMAGE_QUALITY: AiImageQuality = '1k';

export function isAiImageQuality(value: string): value is AiImageQuality {
  return value === '1k' || value === '2k' || value === '4k';
}

/**
 * Recraft only has standard (~1K) and Pro (~2K) Gateway models — no true 4K.
 * Other models expose the full 1K/2K/4K tier list.
 */
export function qualitiesForModel(
  model: string,
): Array<{ label: string; value: AiImageQuality }> {
  if (model.toLowerCase().includes('recraft')) {
    return AI_IMAGE_QUALITIES.filter((option) => option.value !== '4k');
  }
  return AI_IMAGE_QUALITIES;
}

/** Clamp quality to a tier the model actually offers (Recraft 4K → 2K). */
export function coerceQualityForModel(
  model: string,
  quality: AiImageQuality,
): AiImageQuality {
  const allowed = qualitiesForModel(model);
  if (allowed.some((option) => option.value === quality)) {
    return quality;
  }
  return allowed[allowed.length - 1]?.value ?? DEFAULT_AI_IMAGE_QUALITY;
}

export const AI_IMAGE_ASPECT_RATIOS = [
  '1:1',
  '2:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
] as const;

export const DEFAULT_AI_IMAGE_ASPECT_RATIO = '1:1';

export function isAiImageAspectRatio(value: string): boolean {
  return (AI_IMAGE_ASPECT_RATIOS as readonly string[]).includes(value);
}

export type AiImageEditAction =
  | 'enhance'
  | 'expand'
  | 'restyle'
  | 'remove_bg'
  | 'vectorize'
  | 'upscale';

/** Actions served by Recraft's native REST tools instead of AI Gateway. */
export type RecraftUtilityAction = Extract<
  AiImageEditAction,
  'remove_bg' | 'vectorize' | 'upscale'
>;

const RECRAFT_UTILITY_ACTIONS: RecraftUtilityAction[] = ['remove_bg', 'vectorize', 'upscale'];

/** Grid order matters: the UI renders these as two rows of three. */
export const AI_IMAGE_EDIT_ACTIONS: Array<{
  hint: string;
  label: string;
  value: AiImageEditAction;
}> = [
  { label: 'Enhance', value: 'enhance', hint: 'Sharper; pick output quality' },
  { label: 'Expand', value: 'expand', hint: 'Outpaint to a new ratio' },
  { label: 'Restyle', value: 'restyle', hint: 'Repaint in a new style' },
  { label: 'Remove BG', value: 'remove_bg', hint: 'Transparent cutout' },
  { label: 'To SVG', value: 'vectorize', hint: 'Raster → SVG' },
  { label: 'Upscale', value: 'upscale', hint: 'Crisp upscale (sharper, same content)' },
];

const ALL_AI_IMAGE_EDIT_ACTIONS: AiImageEditAction[] = AI_IMAGE_EDIT_ACTIONS.map(
  (action) => action.value,
);

export function isAiImageEditAction(value: string): value is AiImageEditAction {
  return ALL_AI_IMAGE_EDIT_ACTIONS.includes(value as AiImageEditAction);
}

export function isRecraftUtilityAction(
  action: AiImageEditAction | null | undefined,
): action is RecraftUtilityAction {
  return RECRAFT_UTILITY_ACTIONS.includes(action as RecraftUtilityAction);
}

/** Recraft's utility tools take no instructions, so the prompt box is pointless. */
export function editActionSupportsPrompt(action: AiImageEditAction | null | undefined): boolean {
  return !isRecraftUtilityAction(action);
}

export function editActionAcceptsSvgSource(action: AiImageEditAction): boolean {
  return action !== 'vectorize' && action !== 'upscale';
}

export function aiImageEditActionLabel(
  action: AiImageEditAction | null | undefined,
): string | undefined {
  return AI_IMAGE_EDIT_ACTIONS.find((option) => option.value === action)?.label;
}

/**
 * Recraft vectorize / crisp upscale reject SVG input, so the UI has to know the
 * source format. Only the declared media type is authoritative; the URL suffix is
 * a fallback for assets whose media type never reached the client.
 */
export function isSvgAiImageSource(source: {
  dataUrl?: string;
  mediaType?: string;
  url?: string;
}): boolean {
  if (source.mediaType) {
    return source.mediaType === 'image/svg+xml';
  }
  if (source.dataUrl) {
    return source.dataUrl.startsWith('data:image/svg+xml');
  }
  if (source.url) {
    const withoutQuery = source.url.split(/[?#]/)[0] ?? '';
    return withoutQuery.toLowerCase().endsWith('.svg');
  }
  return false;
}

/** Pick the gateway model for a canvas AI image edit action. */
export function resolveAiImageEditModel(
  action: AiImageEditAction | null | undefined,
): string {
  return action === 'expand' ? AI_IMAGE_EXPAND_MODEL : AI_IMAGE_EDIT_MODEL;
}

/** Expand lets the user pick an output aspect ratio. */
export function editActionSupportsRatio(
  action: AiImageEditAction | null | undefined,
): boolean {
  return action === 'expand';
}

/** Enhance lets the user pick an output quality tier. */
export function editActionSupportsQuality(
  action: AiImageEditAction | null | undefined,
): boolean {
  return action === 'enhance';
}

export const AI_IMAGE_MAX_REFERENCE_IMAGES = 4;

/** Shared UI + API cap for the user-entered AI image prompt / edit note. */
export const AI_IMAGE_MAX_PROMPT_CHARS = 3000;
export const AI_IMAGE_EDIT_MAX_PROMPT_CHARS = 2000;

/** Return an error message when the prompt exceeds the shared cap; null when ok. */
export function aiImagePromptLengthError(
  prompt: string,
  maxChars = AI_IMAGE_MAX_PROMPT_CHARS,
): string | null {
  if (prompt.length > maxChars) {
    return `Prompt must be ${maxChars} characters or fewer.`;
  }
  return null;
}

/**
 * Recraft V4.1 on AI Gateway currently only works for text-to-image. Passing any
 * reference image (image-to-image / vectorize) returns provider 404 — same class
 * of failure as Seedream reference-image routing. Gemini and GPT Image accept refs.
 */
export function maxReferenceImagesForModel(model: string): number {
  return model.toLowerCase().includes('recraft') ? 0 : AI_IMAGE_MAX_REFERENCE_IMAGES;
}

export function modelSupportsReferenceImages(model: string): boolean {
  return maxReferenceImagesForModel(model) > 0;
}

/**
 * Raster only. Generated SVG lives in the SVG tab, which calls dedicated SVG
 * models (`aiSvgOptions.ts`) instead of a raster model's vector style.
 */
export type AiImageFileFormat = 'png' | 'jpeg' | 'webp';

export const DEFAULT_AI_IMAGE_FILE_FORMAT: AiImageFileFormat = 'jpeg';

export const AI_IMAGE_FILE_FORMATS: AiImageFileFormat[] = ['jpeg', 'png', 'webp'];

export function isAiImageFileFormat(value: string): value is AiImageFileFormat {
  return value === 'png' || value === 'jpeg' || value === 'webp';
}

/** Fall back to the default when the client sends an unsupported format. */
export function coerceAiImageFileFormat(format: string | undefined): AiImageFileFormat {
  if (format && isAiImageFileFormat(format)) {
    return format;
  }
  return DEFAULT_AI_IMAGE_FILE_FORMAT;
}

/** Provider options that request a specific output format when supported. */
export function providerOptionsForFileFormat(
  model: string,
  format: AiImageFileFormat,
): Record<string, Record<string, string>> | undefined {
  const id = model.toLowerCase();
  if (id.includes('openai') || id.includes('gpt-image')) {
    // Note: gpt-image-2 does not support background:"transparent" (OpenAI rejects it).
    return { openai: { outputFormat: format } };
  }
  if (id.includes('recraft')) {
    return { recraft: { responseFormat: format } };
  }
  return undefined;
}

/** Reference image handed from the client to the server. */
export type AiImageReferenceInput = {
  url?: string;
  dataUrl?: string;
};

/** Cross-panel request: open the AI Image panel with an image attached. */
export type AiImageRequest = {
  image: {
    label?: string;
    url: string;
  };
  nonce: number;
  tab: 'generate' | 'edit';
};

function appendUserNote(base: string, prompt: string | undefined): string {
  const note = prompt?.trim();
  return note ? `${base} Additional instructions: ${note}` : base;
}

/** Theme-color clause for generation prompts when Colors are set. Author: Mike */
export function aiImageBrandColorsFragment(colors: readonly string[] | undefined): string {
  const list = (colors ?? []).map((color) => color.trim()).filter(Boolean);
  if (list.length === 0) {
    return '';
  }
  return `Theme colors: ${list.join(', ')}`;
}

/** Append brand theme colors to a user prompt (client-side, before style fold). */
export function appendAiImageBrandColors(
  prompt: string,
  colors: readonly string[] | undefined,
): string {
  const text = prompt.trim();
  const fragment = aiImageBrandColorsFragment(colors);
  return fragment ? `${text}. ${fragment}.` : text;
}

/** Build the final generation prompt by folding the chosen style into the text. */
export function buildAiImagePrompt(prompt: string, style?: string): string {
  const text = prompt.trim();
  const fragment = aiImageStyleFragment(style);
  return fragment ? `${text}. Style: ${fragment}.` : text;
}

/**
 * Build the instruction text for a Gateway edit action; the user's note is appended
 * when present. Recraft utility actions take no prompt and never reach this.
 */
export function buildAiImageEditPrompt(options: {
  action: Exclude<AiImageEditAction, RecraftUtilityAction>;
  aspectRatio?: string;
  prompt?: string;
  style?: string;
}): string {
  switch (options.action) {
    case 'enhance':
      return appendUserNote(
        'Enhance this image to be sharper, clearer and higher resolution. ' +
          'Recover fine details and textures while preserving the original subject, composition and colors.',
        options.prompt,
      );
    case 'expand':
      return appendUserNote(
        `Outpaint this image, extending the scene seamlessly to a ${options.aspectRatio ?? '1:1'} aspect ratio. ` +
          'Continue the background, lighting and perspective naturally; keep the original content unchanged.',
        options.prompt,
      );
    case 'restyle': {
      const fragment = aiImageStyleFragment(options.style);
      const base = fragment
        ? `Repaint this image in ${fragment} style. ` +
          'Preserve the subject, layout and composition; change only the artistic style.'
        : 'Give this image a fresh, cohesive artistic style while preserving the subject, layout and composition.';
      return appendUserNote(base, options.prompt);
    }
  }
}
