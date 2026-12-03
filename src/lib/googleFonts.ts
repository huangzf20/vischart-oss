export type GoogleFontCategory =
  | 'Sans Serif'
  | 'Serif'
  | 'Display'
  | 'Handwriting'
  | 'Monospace';

export type GoogleFontFamily = {
  family: string;
  category: GoogleFontCategory;
};

export type GoogleFontSearchResult = {
  fonts: GoogleFontFamily[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
};

type GoogleFontAxis = {
  tag: string;
  min: number;
  max: number;
};

type GoogleFontMetadataEntry = {
  family: string;
  category: string;
  fonts: Record<string, unknown>;
  axes?: GoogleFontAxis[];
};

type GoogleFontsMetadata = {
  familyMetadataList: GoogleFontMetadataEntry[];
};

type FontWeightMeta = {
  weights: number[];
  wghtAxis?: { min: number; max: number };
};

const GOOGLE_FONTS_METADATA_URL = '/google-fonts-metadata.json';

const loadedFontFamilies = new Set<string>();
const loadingFontFamilies = new Map<string, Promise<void>>();

let cachedFonts: GoogleFontFamily[] | null = null;
let fontMetaByFamily: Map<string, FontWeightMeta> | null = null;
let cachePromise: Promise<GoogleFontFamily[]> | null = null;

function normalizeCategory(category: string): GoogleFontCategory {
  switch (category) {
    case 'Serif':
    case 'Display':
    case 'Handwriting':
    case 'Monospace':
      return category;
    default:
      return 'Sans Serif';
  }
}

function parseFontWeights(fonts: Record<string, unknown>): number[] {
  return Object.keys(fonts)
    .filter((key) => !key.endsWith('i'))
    .map((key) => Number(key))
    .filter((weight) => Number.isFinite(weight))
    .sort((left, right) => left - right);
}

function parseWghtAxis(axes?: GoogleFontAxis[]): FontWeightMeta['wghtAxis'] {
  const axis = axes?.find((entry) => entry.tag === 'wght');
  if (!axis) {
    return undefined;
  }

  return {
    min: Math.round(axis.min),
    max: Math.round(axis.max),
  };
}

function buildFontWeightMeta(entry: GoogleFontMetadataEntry): FontWeightMeta {
  const weights = parseFontWeights(entry.fonts);
  return {
    weights: weights.length > 0 ? weights : [400],
    wghtAxis: parseWghtAxis(entry.axes),
  };
}

async function fetchAllFonts(): Promise<GoogleFontFamily[]> {
  const response = await fetch(GOOGLE_FONTS_METADATA_URL);

  if (!response.ok) {
    throw new Error(`Google Fonts metadata request failed (${response.status}).`);
  }

  const payload = (await response.json()) as GoogleFontsMetadata;
  fontMetaByFamily = new Map(
    payload.familyMetadataList.map((entry) => [entry.family, buildFontWeightMeta(entry)]),
  );

  return payload.familyMetadataList.map((entry) => ({
    family: entry.family,
    category: normalizeCategory(entry.category),
  }));
}

export async function getGoogleFontsCatalog(): Promise<GoogleFontFamily[]> {
  if (cachedFonts) {
    return cachedFonts;
  }

  if (!cachePromise) {
    cachePromise = fetchAllFonts()
      .then((fonts) => {
        cachedFonts = fonts;
        return fonts;
      })
      .finally(() => {
        cachePromise = null;
      });
  }

  return cachePromise;
}

async function getFontWeightMeta(family: string): Promise<FontWeightMeta> {
  await getGoogleFontsCatalog();
  return getFontWeightMetaSync(family);
}

export function getFontWeightMetaSync(family: string): FontWeightMeta {
  return fontMetaByFamily?.get(family) ?? { weights: [400] };
}

export function clampFontWeightToMeta(requested: number, meta: FontWeightMeta): number {
  const { weights, wghtAxis } = meta;

  if (wghtAxis) {
    return Math.round(Math.min(Math.max(requested, wghtAxis.min), wghtAxis.max));
  }

  if (weights.length === 0) {
    return requested;
  }

  if (weights.includes(requested)) {
    return requested;
  }

  return weights.reduce((closest, weight) =>
    Math.abs(weight - requested) < Math.abs(closest - requested) ? weight : closest,
  );
}

/** Snap requested weight to weights the font actually provides (canvas2d does not synthesize). */
export function resolveGoogleFontWeight(family: string, requested: number): number {
  return clampFontWeightToMeta(requested, getFontWeightMetaSync(family));
}

export function buildGoogleFontsCssUrl(family: string, meta: FontWeightMeta): string {
  const encoded = encodeURIComponent(family).replace(/%20/g, '+');
  const { weights, wghtAxis } = meta;

  if (wghtAxis && wghtAxis.max - wghtAxis.min > 1) {
    return `https://fonts.googleapis.com/css2?family=${encoded}:wght@${wghtAxis.min}..${wghtAxis.max}&display=swap`;
  }

  if (weights.length === 1) {
    return weights[0] === 400
      ? `https://fonts.googleapis.com/css2?family=${encoded}&display=swap`
      : `https://fonts.googleapis.com/css2?family=${encoded}:wght@${weights[0]}&display=swap`;
  }

  return `https://fonts.googleapis.com/css2?family=${encoded}:wght@${weights.join(';')}&display=swap`;
}

export function buildGoogleFontFamilyValue(
  family: string,
  category: GoogleFontCategory = 'Sans Serif',
): string {
  switch (category) {
    case 'Serif':
      return `"${family}", Georgia, serif`;
    case 'Handwriting':
      return `"${family}", cursive`;
    case 'Monospace':
      return `"${family}", "SFMono-Regular", Consolas, monospace`;
    case 'Display':
    case 'Sans Serif':
    default:
      return `"${family}", "Segoe UI", Arial, sans-serif`;
  }
}

export function extractFontFace(fontFamily?: string): string | null {
  if (!fontFamily) {
    return null;
  }

  const match = fontFamily.match(/"([^"]+)"/);
  return match?.[1] ?? null;
}

export async function searchGoogleFonts(input: {
  query: string;
  limit?: number;
  offset?: number;
}): Promise<GoogleFontSearchResult> {
  const catalog = await getGoogleFontsCatalog();
  const query = input.query.trim().toLowerCase();
  const limit = Math.min(Math.max(input.limit ?? 24, 1), 60);
  const offset = Math.max(input.offset ?? 0, 0);

  const filtered = query
    ? catalog.filter((font) => font.family.toLowerCase().includes(query))
    : catalog;

  const fonts = filtered.slice(offset, offset + limit);

  return {
    fonts,
    total: filtered.length,
    offset,
    limit,
    hasMore: offset + fonts.length < filtered.length,
  };
}

async function waitForStylesheet(link: HTMLLinkElement): Promise<void> {
  if (link.sheet) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener(
      'error',
      () => reject(new Error(`Failed to load Google Font stylesheet for ${link.id}`)),
      { once: true },
    );
  });
}

async function ensureStylesheet(family: string): Promise<HTMLLinkElement> {
  const id = `google-font-${family.replace(/\s+/g, '-').toLowerCase()}`;
  const existing = document.getElementById(id);

  if (existing instanceof HTMLLinkElement) {
    await waitForStylesheet(existing);
    return existing;
  }

  const meta = await getFontWeightMeta(family);
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = buildGoogleFontsCssUrl(family, meta);
  document.head.appendChild(link);
  await waitForStylesheet(link);
  return link;
}

export async function loadGoogleFont(family: string): Promise<void> {
  const normalized = family.trim();
  if (!normalized || loadedFontFamilies.has(normalized)) {
    return;
  }

  const pending = loadingFontFamilies.get(normalized);
  if (pending) {
    return pending;
  }

  const loadPromise = (async () => {
    if (typeof document === 'undefined') {
      return;
    }

    await ensureStylesheet(normalized);

    try {
      const spec = `16px "${normalized}"`;
      await document.fonts.load(spec);
      if (document.fonts.check(spec)) {
        loadedFontFamilies.add(normalized);
      }
    } catch {
      // Stylesheet load is enough for preview; font loading can fail on restricted networks.
    }
  })().finally(() => {
    loadingFontFamilies.delete(normalized);
  });

  loadingFontFamilies.set(normalized, loadPromise);
  return loadPromise;
}

export async function preloadGoogleFonts(families: string[]): Promise<void> {
  const unique = [...new Set(families.map((family) => family.trim()).filter(Boolean))];
  await Promise.all(unique.map((family) => loadGoogleFont(family)));
}
