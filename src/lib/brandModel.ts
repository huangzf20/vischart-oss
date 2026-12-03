export type BrandGuidelines = {
  industry?: string;
  audience?: string;
  values?: Array<{ name: string; note?: string }>;
  style?: string;
  notes?: string;
};

export type BrandFontSource = 'system' | 'google' | 'upload';
export type BrandFontStyle = 'italic' | 'normal';

export type BrandFontFace = {
  weight: number;
  style: BrandFontStyle;
  bucket: 'brand-fonts';
  storagePath: string;
  mediaType: string;
  byteSize: number;
};

export type BrandFont = {
  id: string;
  family: string;
  value: string;
  source: BrandFontSource;
  faces: BrandFontFace[];
};

/** Insert or replace a brand font in a list (by id). Author: Mike */
export function replaceBrandFont(fonts: BrandFont[], font: BrandFont): BrandFont[] {
  const index = fonts.findIndex((item) => item.id === font.id);
  if (index === -1) {
    return [...fonts, font];
  }
  const next = fonts.slice();
  next[index] = font;
  return next;
}

export type BrandKind = 'custom' | 'preset';

export const BRAND_CHART_FONT_ROLES = [
  'title',
  'valueLabel',
  'xAxis',
  'yAxis',
  'legend',
] as const;

export type BrandChartFontRole = (typeof BRAND_CHART_FONT_ROLES)[number];

export type BrandChartFonts = Partial<Record<BrandChartFontRole, string>>;

export type ResolvedBrand = {
  kind: BrandKind;
  id: string;
  name: string;
  guidelines: BrandGuidelines;
  fonts: BrandFont[];
  defaultFont: BrandFont | null;
  brandColors: string[];
  chartExtensionColors: string[];
  chartFonts: BrandChartFonts;
  textColor: string | null;
  shapeColor: string | null;
  mapAreaColor: string | null;
  mapBorderColor: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export function normalizeBrandChartFonts(value: unknown): BrandChartFonts {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const input = value as Record<string, unknown>;
  const result: BrandChartFonts = {};
  for (const role of BRAND_CHART_FONT_ROLES) {
    const raw = input[role];
    if (typeof raw === 'string' && raw.trim()) {
      result[role] = raw.trim();
    }
  }
  return result;
}

export type BrandSelection = Pick<ResolvedBrand, 'id' | 'kind'>;

const SHORT_HEX = /^#([0-9a-f]{3})$/i;
const LONG_HEX = /^#([0-9a-f]{6})$/i;

export function normalizeBrandColor(value: string): string | null {
  const trimmed = value.trim();
  const long = LONG_HEX.exec(trimmed);
  if (long) {
    return `#${long[1].toLowerCase()}`;
  }

  const short = SHORT_HEX.exec(trimmed);
  if (!short) {
    return null;
  }

  return `#${short[1]
    .split('')
    .map((part) => `${part}${part}`)
    .join('')
    .toLowerCase()}`;
}

export function appendUniqueBrandColors(existing: string[], additions: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const candidate of [...existing, ...additions]) {
    const normalized = normalizeBrandColor(candidate);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}

function randomHexColor(): string {
  return `#${Math.floor(Math.random() * 0x1000000)
    .toString(16)
    .padStart(6, '0')}`;
}

export function resolveChartPalette(
  brand: ResolvedBrand,
  seriesCount: number,
  generateColor: () => string = randomHexColor,
): string[] {
  const target = Math.max(0, Math.floor(seriesCount));
  const palette = appendUniqueBrandColors(brand.brandColors, brand.chartExtensionColors).slice(
    0,
    target,
  );
  let attempts = 0;

  while (palette.length < target && attempts < target * 20 + 20) {
    attempts += 1;
    const generated = normalizeBrandColor(generateColor());
    if (generated && !palette.includes(generated)) {
      palette.push(generated);
    }
  }

  return palette;
}

/**
 * Flattens the structured guideline fields kept by presets into the single free
 * text area used by the Brand panel, so nothing is hidden from the editor.
 */
export function brandGuidelinesToText(guidelines: BrandGuidelines): string {
  return [
    guidelines.industry,
    guidelines.audience,
    guidelines.values?.map((value) => (value.note ? `${value.name}: ${value.note}` : value.name))
      .join(', '),
    guidelines.style,
    guidelines.notes,
  ]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join('\n');
}

function hasGuidelines(guidelines: BrandGuidelines): boolean {
  return Boolean(
    guidelines.industry?.trim() ||
      guidelines.audience?.trim() ||
      guidelines.style?.trim() ||
      guidelines.notes?.trim() ||
      guidelines.values?.some((value) => value.name.trim() || value.note?.trim()),
  );
}

export function brandConfigurationCount(brand: ResolvedBrand): number {
  return [
    hasGuidelines(brand.guidelines),
    brand.fonts.length > 0,
    brand.brandColors.length > 0 || Boolean(brand.textColor) || Boolean(brand.shapeColor),
    brand.chartExtensionColors.length > 0,
  ].filter(Boolean).length;
}
