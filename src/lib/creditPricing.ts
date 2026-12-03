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

export const CREDIT_PACKS = [
  { id: 'starter', name: 'Starter', credits: 1_000, priceCents: 899 },
  { id: 'standard', name: 'Standard', credits: 2_500, priceCents: 2_099 },
  { id: 'value', name: 'Value', credits: 5_000, priceCents: 3_999 },
] as const;

export type CreditPack = (typeof CREDIT_PACKS)[number];
export type TopupMode = 'test' | 'prod';
export const TOPUP_RETURN_PARAM = 'credit_topup';

export function isTopupId(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

export function findCreditPack(id: unknown): CreditPack | undefined {
  return CREDIT_PACKS.find((pack) => pack.id === id);
}
