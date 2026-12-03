import { styleOptions } from '../../data/composerOptions';
import type { GenerateInput } from './types';
import { buildBrandPromptText } from './brandPrompt';

/** Affirmative "paint UI into the image" asks — not the words "no text/charts". */
const RENDER_UI_IN_BG =
  /\b(with|include|show|add|render|display|featuring)\s+(big\s+)?(text|numbers?|charts?|logos?|typography|headlines?)\b/i;

export function sanitizeBackgroundImagePrompt(prompt: string): string {
  const cleaned = prompt
    .replace(RENDER_UI_IN_BG, 'atmospheric depth')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned.length > 0 ? cleaned : 'rich editorial atmospheric backdrop';
  if (/no text|no charts|no logos/i.test(base)) {
    return base;
  }
  return `${base} Atmosphere and environment only — do not render text, numbers, charts, or logos.`;
}

/**
 * Build a full-bleed poster backdrop prompt. Do NOT list per-component empty boxes —
 * that steers image models toward a tiny icon in leftover space.
 */
export function buildBackgroundImagePrompt(
  atmospherePrompt: string,
  input: GenerateInput,
): string {
  const styleLabel =
    styleOptions.find((option) => option.value === input.styleId)?.label ?? input.styleId ?? null;

  return [
    'Full-bleed editorial data-poster BACKGROUND filling the entire frame edge to edge.',
    'Cinematic environment: lighting, color grade, atmosphere, texture, and depth across the whole canvas.',
    'NOT an icon, logo, sticker, emoji, mascot, badge, or any small centered graphic on empty space.',
    'NOT a transparent cutout, product packshot, or white studio void.',
    'Keep mid/low contrast soft zones so typography and charts can overlay later; detail should stay subtle under UI.',
    'Absolutely no text, letters, numbers, charts, watermarks, logos, or UI chrome in the image.',
    `Backdrop atmosphere: ${atmospherePrompt.trim()}`,
    styleLabel ? `Visual style direction: ${styleLabel}.` : '',
    buildBrandPromptText(input),
    input.prompt.trim()
      ? `Overall brief (mood only, ignore any request for text/icons): ${input.prompt.trim()}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}
