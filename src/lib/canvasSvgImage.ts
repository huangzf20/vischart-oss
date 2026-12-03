/** Author: Mike */

import {
  CURRENT_COLOR_KEY,
  applyColorMapToSvg,
  sanitizeCanvasIconSvg,
} from './canvasIconSvg';
import { isGradientImageSrc } from './imageStyle';
import { isIconifyIconSrc } from './iconifyIcons';
import { fetchIconifySvg } from './iconifySvg';

/** Fetched SVG sources kept for recoloring; capped so documents cannot grow it forever. */
const SVG_TEXT_CACHE_LIMIT = 32;

const svgTexts = new Map<string, string>();
const inFlightFetches = new Map<string, Promise<string | null>>();

/**
 * Any SVG artwork an image element can paint: an inline `data:image/svg+xml`
 * URL, an `asset:` ref, or a storage / static `.svg` URL. Library icons match
 * too — they are routed to the Icon Editor before this is consulted.
 */
export function isSvgImageSrc(src: string): boolean {
  if (!src || isGradientImageSrc(src)) {
    return false;
  }
  if (src.startsWith('data:')) {
    return src.startsWith('data:image/svg');
  }
  const [path] = src.split(/[?#]/, 1);
  return path.toLowerCase().endsWith('.svg');
}

export function hasSvgColorOverrides(colorMap?: Record<string, string>): boolean {
  return Boolean(colorMap && Object.keys(colorMap).length > 0);
}

function evictOverflow(): void {
  while (svgTexts.size > SVG_TEXT_CACHE_LIMIT) {
    const oldest = svgTexts.keys().next().value;
    if (oldest === undefined) {
      return;
    }
    svgTexts.delete(oldest);
  }
}

/** Cached source markup, or null when it has not been fetched yet. */
export function peekSvgText(src: string): string | null {
  const cached = svgTexts.get(src);
  if (cached === undefined) {
    return null;
  }
  svgTexts.delete(src);
  svgTexts.set(src, cached);
  return cached;
}

/**
 * Read the SVG source behind an image src. Failures resolve to null and are not
 * cached, so a later render retries. Cross-origin hosts the CSP does not allow
 * simply stay unrecolorable.
 */
export function fetchSvgText(src: string): Promise<string | null> {
  if (isIconifyIconSrc(src)) return fetchIconifySvg(src);
  const cached = peekSvgText(src);
  if (cached !== null) {
    return Promise.resolve(cached);
  }

  const pending = inFlightFetches.get(src);
  if (pending) {
    return pending;
  }

  const request = (async () => {
    try {
      const response = await fetch(src);
      if (!response.ok) {
        return null;
      }
      const text = await response.text();
      if (!text.includes('<svg')) {
        return null;
      }
      svgTexts.set(src, text);
      evictOverflow();
      return text;
    } catch {
      return null;
    } finally {
      inFlightFetches.delete(src);
    }
  })();

  inFlightFetches.set(src, request);
  return request;
}

/**
 * Remap the paints of standalone SVG markup. Unlike the icon variant this keeps
 * the intrinsic `width` / `height` / `viewBox`, because the result is painted as
 * an image (CSS background, export bitmap) rather than inlined into the page.
 */
export function recolorSvgMarkup(
  svgText: string,
  colorMap: Record<string, string>,
): string | null {
  if (!hasSvgColorOverrides(colorMap)) {
    return null;
  }

  let markup = svgText;
  const currentMapped = colorMap[CURRENT_COLOR_KEY];
  if (currentMapped) {
    markup = markup.replaceAll(/currentColor/gi, currentMapped);
  }

  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg || doc.querySelector('parsererror')) {
    return null;
  }

  // Cheap even though an image context cannot script: the markup is authored
  // elsewhere (uploads, AI output) and the same value feeds the export canvas.
  sanitizeCanvasIconSvg(svg);

  const solidMap = { ...colorMap };
  delete solidMap[CURRENT_COLOR_KEY];
  applyColorMapToSvg(svg, solidMap);

  return svg.outerHTML;
}

export function svgMarkupToDataUrl(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

/** Recolored data URL for already-fetched markup, or null when nothing changes. */
export function recoloredSvgSrcFromText(
  svgText: string,
  colorMap?: Record<string, string>,
): string | null {
  if (!hasSvgColorOverrides(colorMap)) {
    return null;
  }
  const markup = recolorSvgMarkup(svgText, colorMap!);
  return markup ? svgMarkupToDataUrl(markup) : null;
}

/**
 * Fetch and recolor in one step. Returns null when the element has no color
 * overrides, the source cannot be read, or the markup does not parse — callers
 * then paint the original src.
 */
export async function fetchRecoloredSvgSrc(
  src: string,
  colorMap?: Record<string, string>,
): Promise<string | null> {
  if (!isSvgImageSrc(src) || !hasSvgColorOverrides(colorMap)) {
    return null;
  }
  const svgText = await fetchSvgText(src);
  return svgText ? recoloredSvgSrcFromText(svgText, colorMap) : null;
}
