import type { CanvasDocument, CanvasElement, TextElement, TextRole } from './canvasModel';
import { embedUploadedBrandFonts, isBrandUploadedFont } from './brandFonts';
import type { BrandFont } from './brandModel';
import {
  buildGoogleFontFamilyValue,
  extractFontFace,
  getGoogleFontsCatalog,
  preloadGoogleFonts,
  resolveGoogleFontWeight,
  type GoogleFontCategory,
} from './googleFonts';

export type CanvasFontOption = {
  face: string;
  label: string;
  value: string;
  category: GoogleFontCategory;
  isSystem?: boolean;
};

export const canvasFontOptions: CanvasFontOption[] = [
  {
    face: 'System UI',
    label: 'System UI',
    value: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
    category: 'Sans Serif',
    isSystem: true,
  },
  {
    face: 'Segoe UI',
    label: 'Segoe UI',
    value: '"Segoe UI", Arial, sans-serif',
    category: 'Sans Serif',
    isSystem: true,
  },
  {
    face: 'Helvetica Neue',
    label: 'Helvetica Neue',
    value: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    category: 'Sans Serif',
    isSystem: true,
  },
  {
    face: 'Arial',
    label: 'Arial',
    value: 'Arial, Helvetica, sans-serif',
    category: 'Sans Serif',
    isSystem: true,
  },
  {
    face: 'Georgia',
    label: 'Georgia',
    value: 'Georgia, "Times New Roman", serif',
    category: 'Serif',
    isSystem: true,
  },
  {
    face: 'Times New Roman',
    label: 'Times New Roman',
    value: '"Times New Roman", Times, serif',
    category: 'Serif',
    isSystem: true,
  },
  {
    face: 'Verdana',
    label: 'Verdana',
    value: 'Verdana, Geneva, sans-serif',
    category: 'Sans Serif',
    isSystem: true,
  },
  {
    face: 'Courier New',
    label: 'Courier New',
    value: '"Courier New", Courier, monospace',
    category: 'Monospace',
    isSystem: true,
  },
];

export const CANVAS_BODY_FONT_FAMILY = canvasFontOptions[0].value;
export const CANVAS_DISPLAY_FONT_FAMILY = canvasFontOptions[1].value;

const DISPLAY_ROLES = new Set<TextRole>(['headline', 'stat']);
const systemFontFaces = new Set(
  canvasFontOptions.filter((option) => option.isSystem).map((option) => option.face),
);

export function isCanvasSystemFont(face: string): boolean {
  return systemFontFaces.has(face);
}

export function defaultCanvasFontFamily(role?: TextRole): string {
  return role && DISPLAY_ROLES.has(role) ? CANVAS_DISPLAY_FONT_FAMILY : CANVAS_BODY_FONT_FAMILY;
}

/** First family in a CSS font stack, stripped of quotes/whitespace. */
function extractPrimaryFamily(fontFamily: string): string {
  const first = fontFamily.split(',')[0] ?? fontFamily;
  return first.trim().replace(/^["']|["']$/g, '');
}

export function normalizeCanvasFontFamily(fontFamily?: string, role?: TextRole): string {
  if (!fontFamily) {
    return defaultCanvasFontFamily(role);
  }

  const exactMatch = canvasFontOptions.find((option) => option.value === fontFamily);
  if (exactMatch) {
    return exactMatch.value;
  }

  // Match only the primary family, not fallback entries in the stack. Otherwise a
  // Google font like `"Fredoka", "Segoe UI", Arial, sans-serif` would wrongly match
  // the "Segoe UI"/"Arial" fallbacks and get downgraded to a system font on export.
  const primary = extractPrimaryFamily(fontFamily).toLowerCase();
  const match = canvasFontOptions.find(
    (option) => option.label.toLowerCase() === primary,
  );

  if (match) {
    return match.value;
  }

  const face = extractFontFace(fontFamily);
  if (face) {
    return fontFamily;
  }

  return buildGoogleFontFamilyValue(fontFamily);
}

export function canvasFontFace(fontFamily?: string, role?: TextRole): string {
  const normalized = normalizeCanvasFontFamily(fontFamily, role);
  const match = canvasFontOptions.find((option) => option.value === normalized);
  if (match) {
    return match.face;
  }

  return extractFontFace(normalized) ?? 'System UI';
}

/** Everything font loading needs, so shape text can join without a full `TextElement`. */
export type CanvasFontRequest = Pick<
  TextElement,
  'fontFamily' | 'fontSize' | 'fontWeight' | 'role'
>;

export function resolveCanvasTextFontWeight(element: CanvasFontRequest): number {
  const face = canvasFontFace(element.fontFamily, element.role);
  if (isCanvasSystemFont(face)) {
    return element.fontWeight;
  }
  return resolveGoogleFontWeight(face, element.fontWeight);
}

export function buildCanvasContextFont(element: CanvasFontRequest): string {
  const family = normalizeCanvasFontFamily(
    element.fontFamily ?? CANVAS_BODY_FONT_FAMILY,
    element.role,
  );
  const weight = resolveCanvasTextFontWeight(element);
  return `${weight} ${element.fontSize}px ${family}`;
}

export const CANVAS_FONT_PROMPT_OPTIONS =
  'system fonts (System UI, Segoe UI, Helvetica Neue, Arial, Georgia) or any Google Font family name';

function collectGoogleFontFaces(textElements: CanvasFontRequest[]): string[] {
  return [
    ...new Set(
      textElements
        .map((element) => canvasFontFace(element.fontFamily, element.role))
        .filter((face) => !isCanvasSystemFont(face) && !isBrandUploadedFont(face)),
    ),
  ];
}

/**
 * Chart title / legend / label styles that can carry a custom family. Read
 * from the raw settings rather than `resolveChartSettings` to avoid a cycle;
 * unset styles fall back to the system family, which needs no loading.
 */
const CHART_TEXT_STYLE_KEYS = [
  'titleStyle',
  'legendStyle',
  'valueLabelStyle',
  'xAxisLabelStyle',
  'yAxisLabelStyle',
] as const;

/** Font requests from text elements, text held inside shapes, and chart text. */
export function collectCanvasFontRequests(elements: CanvasElement[]): CanvasFontRequest[] {
  const requests: CanvasFontRequest[] = [];
  for (const element of elements) {
    if (element.type === 'text') {
      requests.push(element);
      continue;
    }
    if (element.type === 'shape' && element.text) {
      requests.push(element.text);
      continue;
    }
    if (element.type === 'chart') {
      for (const key of CHART_TEXT_STYLE_KEYS) {
        const style = element.chartSettings?.[key];
        if (!style?.fontFamily) {
          continue;
        }
        requests.push({
          fontFamily: style.fontFamily,
          fontSize: style.fontSize ?? 12,
          fontWeight: 'fontWeight' in style ? (style.fontWeight ?? 400) : 400,
        });
      }
    }
  }
  return requests;
}

export function collectCanvasDocumentGoogleFontFaces(canvasDocument: CanvasDocument): string[] {
  return collectGoogleFontFaces(
    canvasDocument.slides.flatMap((slide) => collectCanvasFontRequests(slide.elements)),
  );
}

export function collectCanvasDocumentFontFaces(canvasDocument: CanvasDocument): string[] {
  return [
    ...new Set(
      canvasDocument.slides
        .flatMap((slide) => collectCanvasFontRequests(slide.elements))
        .map((element) => canvasFontFace(element.fontFamily, element.role)),
    ),
  ];
}

export function embedUsedUploadedBrandFonts(
  canvasDocument: CanvasDocument,
  fonts: BrandFont[],
): CanvasDocument {
  return embedUploadedBrandFonts(
    canvasDocument,
    fonts,
    collectCanvasDocumentFontFaces(canvasDocument),
  );
}

/** Ensures Google Fonts used by text elements are loaded for canvas2d export. */
export async function ensureCanvasTextFontsLoaded(
  textElements: CanvasFontRequest[],
): Promise<void> {
  if (typeof globalThis.document === 'undefined') {
    return;
  }

  const googleFaces = collectGoogleFontFaces(textElements);
  if (googleFaces.length === 0) {
    return;
  }

  await getGoogleFontsCatalog();
  await preloadGoogleFonts(googleFaces);

  const loadSpecs = new Set<string>();
  for (const element of textElements) {
    const face = canvasFontFace(element.fontFamily, element.role);
    if (isCanvasSystemFont(face)) {
      continue;
    }
    loadSpecs.add(buildCanvasContextFont(element));
  }

  await Promise.all(
    [...loadSpecs].map((spec) => globalThis.document.fonts.load(spec).catch(() => undefined)),
  );
  await globalThis.document.fonts.ready;
}
