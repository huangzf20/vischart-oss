/**
 * Iconify search candidates for one draft asset, ordered most → least similar.
 * The draft supplies the similar keywords; local variants only fill the tail so a
 * sparse draft still gets several shots before we pay for a generated icon.
 * Author: Mike
 */
import type { CanvasDraftAsset } from './canvasDraftSchema';

export const MAX_ICON_QUERY_CANDIDATES = 10;

/** Words that describe the rendering, not the subject — useless as Iconify queries. */
const NOISE_WORDS = new Set([
  'a',
  'an',
  'and',
  'bold',
  'clean',
  'colored',
  'colour',
  'coloured',
  'duotone',
  'filled',
  'flat',
  'for',
  'glyph',
  'graphic',
  'icon',
  'icons',
  'illustration',
  'image',
  'in',
  'line',
  'linear',
  'logo',
  'minimal',
  'modern',
  'monochrome',
  'of',
  'outline',
  'outlined',
  'picture',
  'pictogram',
  'simple',
  'solid',
  'style',
  'stroke',
  'symbol',
  'the',
  'thin',
  'vector',
  'with',
]);

/**
 * Iconify icon names are kebab-case (`address-book`, `trending-up`, `ad-circle-filled`).
 * Spaces / underscores / punctuation all become `-`.
 */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

function meaningfulWords(value: string): string[] {
  return normalize(value)
    .split('-')
    .filter((word) => word.length > 1 && !NOISE_WORDS.has(word));
}

/** Cheap English number agreement flip, so "trends" also tries "trend". */
function numberVariant(word: string): string | null {
  if (word.length > 3 && word.endsWith('ies')) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) {
    return word.slice(0, -1);
  }
  if (word.length > 2 && !word.endsWith('s')) {
    return `${word}s`;
  }
  return null;
}

/**
 * Up to `limit` Iconify queries for one icon asset. Order matters: the caller
 * stops at the first hit, so the most specific keyword must come first.
 */
export function buildIconQueryCandidates(
  asset: Pick<CanvasDraftAsset, 'prompt' | 'query' | 'queryFallbacks'>,
  limit = MAX_ICON_QUERY_CANDIDATES,
): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const push = (value: string | null | undefined): void => {
    if (!value || candidates.length >= limit) {
      return;
    }
    const normalized = normalize(value);
    if (!normalized || seen.has(normalized)) {
      return;
    }
    seen.add(normalized);
    candidates.push(normalized);
  };

  const primary = asset.query ?? '';
  push(primary);
  for (const fallback of asset.queryFallbacks ?? []) {
    push(fallback);
  }

  const primaryWords = meaningfulWords(primary);
  push(primaryWords.join('-'));
  for (const word of primaryWords) {
    push(word);
  }
  for (const word of primaryWords) {
    push(numberVariant(word));
  }

  const promptWords = meaningfulWords(asset.prompt);
  push(promptWords.slice(0, 3).join('-'));
  for (const word of promptWords) {
    push(word);
  }

  return candidates.slice(0, limit);
}
