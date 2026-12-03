export const AI_REQUEST_TYPES = [
  'text_rewrite',
  'chart_assistant',
  'image_generate',
  'image_edit',
  'image_utility',
  'prompt_optimize',
  'svg_generate',
  'compose_pages',
] as const;

export type AiRequestType = (typeof AI_REQUEST_TYPES)[number];

/**
 * compose_pages is charged per generated page; the others are per request.
 * image_utility covers the fixed-price Recraft tools (remove background, vectorize,
 * crisp upscale), which are far cheaper than a full generative edit.
 */
export const CREDIT_COSTS: Record<AiRequestType, number> = {
  text_rewrite: 1,
  chart_assistant: 5,
  image_generate: 40,
  image_edit: 40,
  image_utility: 5,
  prompt_optimize: 2,
  svg_generate: 55,
  compose_pages: 50,
};
