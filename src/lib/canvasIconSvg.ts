/** Author: Mike */

import { isIconifyIconSrc } from './iconifyIcons';
import { fetchIconifySvg } from './iconifySvg';
import { normalizeHex, rgbToHex } from './colorUtils';

export const CURRENT_COLOR_KEY = 'currentColor';

export type CanvasIconStyle = {
  color?: string;
  colorMap?: Record<string, string>;
};

const COLOR_ATTRS = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color'] as const;

const STYLE_COLOR_PROPS = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color'] as const;

/** Common SVG named colors → hex. Unknown names are skipped. */
const NAMED_SVG_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  navy: '#000080',
  teal: '#008080',
  aqua: '#00ffff',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  fuchsia: '#ff00ff',
  lime: '#00ff00',
  maroon: '#800000',
  olive: '#808000',
};

function isPlaceholderRect(element: Element): boolean {
  return (
    element.tagName.toLowerCase() === 'rect' &&
    element.getAttribute('fill') === 'none' &&
    !element.hasAttribute('stroke') &&
    element.getAttribute('width') === '256' &&
    element.getAttribute('height') === '256'
  );
}

export function isOpenMojiSrc(src: string): boolean {
  return src.startsWith('/icons/openmoji/');
}

/** Library SVG icons (Iconify / OpenMoji) — Icon Editor, not Image Editor. */
export function isCanvasIconSrc(src: string): boolean {
  return isIconifyIconSrc(src) || isOpenMojiSrc(src);
}

export function resolveCanvasIconColor(
  element: { color?: string } & { stroke?: string },
  fallback = '#4285f4',
): string {
  return element.color ?? element.stroke ?? fallback;
}

/**
 * Effective remap table for an icon element.
 * Legacy `color` / `stroke` map onto `currentColor` when not already overridden.
 */
export function resolveCanvasIconColorMap(
  element: { color?: string; colorMap?: Record<string, string>; stroke?: string },
): Record<string, string> {
  const map: Record<string, string> = { ...element.colorMap };
  if (map[CURRENT_COLOR_KEY] === undefined) {
    const legacy = element.color ?? element.stroke;
    if (legacy) {
      map[CURRENT_COLOR_KEY] = legacy;
    }
  }
  return map;
}

/** Normalize a paint value to `#rrggbb` or `currentColor`; skip non-solid paints. */
export function normalizeSvgColor(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (
    !value ||
    value === 'none' ||
    value === 'transparent' ||
    value === 'inherit' ||
    value === 'unset' ||
    value === 'initial' ||
    value.startsWith('url(') ||
    value.startsWith('var(')
  ) {
    return null;
  }

  if (value === 'currentcolor') {
    return CURRENT_COLOR_KEY;
  }

  const shortHex = /^#([0-9a-f]{3})$/.exec(value);
  if (shortHex) {
    const [r, g, b] = shortHex[1];
    return `#${r}${r}${g}${g}${b}${b}`;
  }

  if (/^#[0-9a-f]{6}$/.test(value)) {
    return value;
  }

  if (/^#[0-9a-f]{8}$/.test(value)) {
    const alpha = Number.parseInt(value.slice(7, 9), 16) / 255;
    if (alpha < 1) {
      return null;
    }
    return value.slice(0, 7);
  }

  const rgb = /^rgba?\(\s*([\d.]+)\s*[,/\s]\s*([\d.]+)\s*[,/\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(
    value,
  );
  if (rgb) {
    let alpha = 1;
    if (rgb[4] !== undefined) {
      alpha = rgb[4].endsWith('%')
        ? Number.parseFloat(rgb[4]) / 100
        : Number.parseFloat(rgb[4]);
    }
    if (alpha < 1) {
      return null;
    }
    return rgbToHex(Number(rgb[1]), Number(rgb[2]), Number(rgb[3]));
  }

  return NAMED_SVG_COLORS[value] ?? null;
}

function collectColorFromValue(raw: string | null, into: Set<string>): void {
  if (!raw) {
    return;
  }
  const normalized = normalizeSvgColor(raw);
  if (normalized) {
    into.add(normalized);
  }
}

function collectColorsFromStyleAttr(styleAttr: string, into: Set<string>): void {
  for (const prop of STYLE_COLOR_PROPS) {
    const match = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i').exec(styleAttr);
    if (match) {
      collectColorFromValue(match[1], into);
    }
  }
}

/** Unique solid colors (+ currentColor) used by paint attributes in an SVG. */
export function extractCanvasIconColors(svgText: string): string[] {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) {
    return [];
  }

  const colors = new Set<string>();
  svg.querySelectorAll('*').forEach((element) => {
    if (isPlaceholderRect(element)) {
      return;
    }
    for (const attr of COLOR_ATTRS) {
      collectColorFromValue(element.getAttribute(attr), colors);
    }
    const styleAttr = element.getAttribute('style');
    if (styleAttr) {
      collectColorsFromStyleAttr(styleAttr, colors);
    }
  });

  // Prefer currentColor first (monochrome icons), then hex ascending for stable UI.
  const list = [...colors];
  list.sort((a, b) => {
    if (a === CURRENT_COLOR_KEY) {
      return -1;
    }
    if (b === CURRENT_COLOR_KEY) {
      return 1;
    }
    return a.localeCompare(b);
  });
  return list;
}

const PAINT_ATTR_PATTERN = new RegExp(
  `\\b(?:${COLOR_ATTRS.join('|')})\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
  'gi',
);
const STYLE_ATTR_PATTERN = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

/**
 * Solid paints of an SVG ranked by how often they appear, without a DOM — the
 * template studio runs this on the server, where `DOMParser` does not exist.
 * `currentColor` sorts first when present, since a monochrome icon is recolored
 * through that single key.
 */
export function extractSvgColorsByFrequency(svgText: string): string[] {
  const counts = new Map<string, number>();
  const bump = (raw: string | undefined) => {
    if (!raw) {
      return;
    }
    const normalized = normalizeSvgColor(raw);
    if (!normalized) {
      return;
    }
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  };

  for (const match of svgText.matchAll(PAINT_ATTR_PATTERN)) {
    bump(match[1] ?? match[2]);
  }

  for (const match of svgText.matchAll(STYLE_ATTR_PATTERN)) {
    const styleAttr = match[1] ?? match[2] ?? '';
    for (const prop of STYLE_COLOR_PROPS) {
      const propMatch = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i').exec(styleAttr);
      bump(propMatch?.[1]);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => {
      if (a[0] === CURRENT_COLOR_KEY) {
        return -1;
      }
      if (b[0] === CURRENT_COLOR_KEY) {
        return 1;
      }
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    })
    .map(([color]) => color);
}

function remapStyleAttrColors(styleAttr: string, colorMap: Record<string, string>): string {
  let next = styleAttr;
  for (const prop of STYLE_COLOR_PROPS) {
    next = next.replace(
      new RegExp(`((?:^|;)\\s*${prop}\\s*:\\s*)([^;]+)`, 'gi'),
      (full, prefix: string, raw: string) => {
        const normalized = normalizeSvgColor(raw);
        if (!normalized) {
          return full;
        }
        const mapped = colorMap[normalized];
        if (!mapped) {
          return full;
        }
        return `${prefix}${mapped}`;
      },
    );
  }
  return next;
}

/** Rewrite every solid paint in `svg` through `colorMap` (keys are normalized). */
export function applyColorMapToSvg(svg: SVGElement, colorMap: Record<string, string>): void {
  if (Object.keys(colorMap).length === 0) {
    return;
  }

  svg.querySelectorAll('*').forEach((element) => {
    for (const attr of COLOR_ATTRS) {
      const raw = element.getAttribute(attr);
      if (!raw) {
        continue;
      }
      const normalized = normalizeSvgColor(raw);
      if (!normalized) {
        continue;
      }
      const mapped = colorMap[normalized];
      if (mapped) {
        element.setAttribute(attr, mapped);
      }
    }

    const styleAttr = element.getAttribute('style');
    if (styleAttr) {
      element.setAttribute('style', remapStyleAttrColors(styleAttr, colorMap));
    }
  });
}

/**
 * Icon markup comes from a third-party CDN and is injected with innerHTML, so a
 * poisoned or hijacked response must not be able to run anything. Inserted
 * `<script>` never executes, but event-handler attributes and SMIL timing
 * elements (`<animate onbegin>`, `<set attributeName="onload">`) do.
 */
const FORBIDDEN_ICON_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'handler',
  'audio',
  'video',
]);

const HREF_ATTRS = ['href', 'xlink:href'] as const;

function isSafeIconHref(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('#') || trimmed.toLowerCase().startsWith('data:image/');
}

export function sanitizeCanvasIconSvg(svg: SVGElement): void {
  const elements: Element[] = [svg, ...svg.querySelectorAll('*')];

  for (const element of elements) {
    const tag = element.tagName.toLowerCase();
    if (FORBIDDEN_ICON_TAGS.has(tag)) {
      element.remove();
      continue;
    }

    for (const attr of [...element.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        element.removeAttribute(attr.name);
        continue;
      }
      if (
        (HREF_ATTRS as readonly string[]).includes(name) &&
        !isSafeIconHref(attr.value)
      ) {
        element.removeAttribute(attr.name);
      }
    }

    // `<animate attributeName="onclick">` reintroduces a handler at runtime.
    if (
      (tag === 'animate' || tag === 'set' || tag === 'animatetransform') &&
      (element.getAttribute('attributeName') ?? '').toLowerCase().startsWith('on')
    ) {
      element.remove();
    }
  }
}

export function applyCanvasIconStyles(svgText: string, style: CanvasIconStyle): string {
  const colorMap = resolveCanvasIconColorMap(style);

  let markup = svgText;
  const currentMapped = colorMap[CURRENT_COLOR_KEY];
  if (currentMapped) {
    markup = markup.replaceAll(/currentColor/gi, currentMapped);
  } else if (style.color) {
    markup = markup.replaceAll(/currentColor/gi, style.color);
  }

  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) {
    // Unparseable markup is never handed back — it would skip sanitizing.
    return '';
  }

  sanitizeCanvasIconSvg(svg);

  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.removeAttribute('class');

  svg.querySelectorAll('rect').forEach((rect) => {
    if (isPlaceholderRect(rect)) {
      rect.remove();
    }
  });

  // currentColor already string-replaced; apply solid remaps on remaining paints.
  const solidMap = { ...colorMap };
  delete solidMap[CURRENT_COLOR_KEY];
  applyColorMapToSvg(svg, solidMap);

  return svg.outerHTML;
}

export async function fetchStyledCanvasIconMarkup(
  src: string,
  style: CanvasIconStyle,
): Promise<string | null> {
  // Second gate behind the caller's check: this markup ends up in innerHTML,
  // so it may only ever come from the icon sources we ship.
  if (!isCanvasIconSrc(src)) {
    return null;
  }

  try {
    if (isIconifyIconSrc(src)) {
      const svgText = await fetchIconifySvg(src);
      return svgText ? applyCanvasIconStyles(svgText, style) : null;
    }
    const response = await fetch(src);
    if (!response.ok) {
      return null;
    }

    const svgText = await response.text();
    return applyCanvasIconStyles(svgText, style);
  } catch {
    return null;
  }
}

export async function styledCanvasIconToObjectUrl(
  src: string,
  style: CanvasIconStyle,
): Promise<string | null> {
  const markup = await fetchStyledCanvasIconMarkup(src, style);
  if (!markup) {
    return null;
  }

  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  return URL.createObjectURL(blob);
}

export function displayColorForIconSlot(
  original: string,
  element: { color?: string; colorMap?: Record<string, string>; stroke?: string },
  fallback = '#4285f4',
): string {
  const map = resolveCanvasIconColorMap(element);
  if (map[original]) {
    return normalizeHex(map[original]);
  }
  if (original === CURRENT_COLOR_KEY) {
    return normalizeHex(resolveCanvasIconColor(element, fallback));
  }
  return original.startsWith('#') ? normalizeHex(original) : original;
}
