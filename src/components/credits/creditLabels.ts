import type { AiRequestType } from '../../lib/creditsStore';

/**
 * Display names for every priced AI action. Kept in one place so the badge tooltip
 * and the history modal can never drift from the server pricing table.
 * Author: Mike
 */
export const CREDIT_COST_LABELS: Record<AiRequestType, string> = {
  chart_assistant: 'Chart assistant',
  compose_pages: 'AI compose, per page',
  image_edit: 'AI image edit',
  image_generate: 'AI image',
  image_utility: 'AI image utility',
  prompt_optimize: 'Prompt optimization',
  svg_generate: 'SVG generation',
  text_rewrite: 'Text assistant',
};

export const CREDIT_COST_ORDER: AiRequestType[] = [
  'text_rewrite',
  'chart_assistant',
  'image_generate',
  'image_edit',
  'image_utility',
  'prompt_optimize',
  'svg_generate',
  'compose_pages',
];

/** The history modal shows past requests, so compose has no "per page" suffix. */
export const CREDIT_LOG_LABELS: Record<AiRequestType, string> = {
  ...CREDIT_COST_LABELS,
  compose_pages: 'AI compose',
};
