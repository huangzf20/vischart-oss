import type {
  BrandChartFonts,
  BrandFont,
  BrandFontFace,
  BrandFontSource,
  BrandFontStyle,
  BrandGuidelines,
  ResolvedBrand,
} from './brandModel';
import {
  appendUniqueBrandColors,
  normalizeBrandChartFonts,
  normalizeBrandColor,
} from './brandModel';
import { supabase } from './supabase';

export const BRAND_FONTS_BUCKET = 'brand-fonts';
export const BRAND_FONT_MAX_BYTES = 10 * 1024 * 1024;

const SUPPORTED_FONT_EXTENSIONS = new Set(['woff2', 'woff', 'ttf', 'otf']);
const SUPPORTED_FONT_MEDIA_TYPES = new Set([
  'font/woff2',
  'font/woff',
  'font/ttf',
  'font/otf',
  'application/font-woff',
  'application/x-font-ttf',
  'application/vnd.ms-opentype',
]);

/** Canonical Content-Type values accepted by the `brand-fonts` Storage bucket. */
const FONT_MEDIA_TYPE_BY_EXTENSION: Record<string, string> = {
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
};

export type BrandDraft = {
  name: string;
  guidelines: BrandGuidelines;
  brandColors: string[];
  chartExtensionColors: string[];
  chartFonts: BrandChartFonts;
  textColor: string | null;
  shapeColor: string | null;
  mapAreaColor: string | null;
  mapBorderColor: string | null;
  defaultFontId: string | null;
};

export type DuplicateBrandDraft = BrandDraft & {
  fonts: BrandFont[];
  skippedUploadedFonts: boolean;
};

type BrandRow = {
  id: string;
  user_id: string;
  name: string;
  guidelines: BrandGuidelines | null;
  brand_colors: unknown;
  chart_extension_colors: unknown;
  chart_fonts: unknown;
  text_color: string | null;
  shape_color: string | null;
  map_area_color: string | null;
  map_border_color: string | null;
  default_font_id: string | null;
  created_at: string;
  updated_at: string;
};

type BrandFontRow = {
  id: string;
  brand_id: string;
  user_id: string;
  family: string;
  value: string;
  source: BrandFontSource;
  faces: BrandFontFace[] | null;
  created_at: string;
};

const BRAND_SELECT =
  'id, user_id, name, guidelines, brand_colors, chart_extension_colors, chart_fonts, text_color, shape_color, map_area_color, map_border_color, default_font_id, created_at, updated_at';
const BRAND_FONT_SELECT =
  'id, brand_id, user_id, family, value, source, faces, created_at';

async function requireUserId(): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Not authenticated.');
  }
  return data.user.id;
}

function stringsFromJson(value: unknown): string[] {
  return Array.isArray(value)
    ? appendUniqueBrandColors(
        [],
        value.filter((item): item is string => typeof item === 'string'),
      )
    : [];
}

function mapFontRow(row: BrandFontRow): BrandFont {
  return {
    id: row.id,
    family: row.family,
    value: row.value,
    source: row.source,
    faces: Array.isArray(row.faces) ? row.faces : [],
  };
}

function mapBrandRow(row: BrandRow, fontRows: BrandFontRow[]): ResolvedBrand {
  const fonts = fontRows.filter((font) => font.brand_id === row.id).map(mapFontRow);
  return {
    kind: 'custom',
    id: row.id,
    name: row.name,
    guidelines: row.guidelines ?? {},
    fonts,
    defaultFont: fonts.find((font) => font.id === row.default_font_id) ?? null,
    brandColors: stringsFromJson(row.brand_colors),
    chartExtensionColors: stringsFromJson(row.chart_extension_colors),
    chartFonts: normalizeBrandChartFonts(row.chart_fonts),
    textColor: row.text_color ? normalizeBrandColor(row.text_color) : null,
    shapeColor: row.shape_color ? normalizeBrandColor(row.shape_color) : null,
    mapAreaColor: row.map_area_color ? normalizeBrandColor(row.map_area_color) : null,
    mapBorderColor: row.map_border_color ? normalizeBrandColor(row.map_border_color) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowFromDraft(userId: string, draft: BrandDraft) {
  return {
    user_id: userId,
    name: draft.name.trim(),
    guidelines: draft.guidelines,
    brand_colors: appendUniqueBrandColors([], draft.brandColors),
    chart_extension_colors: appendUniqueBrandColors([], draft.chartExtensionColors),
    chart_fonts: normalizeBrandChartFonts(draft.chartFonts),
    text_color: draft.textColor ? normalizeBrandColor(draft.textColor) : null,
    shape_color: draft.shapeColor ? normalizeBrandColor(draft.shapeColor) : null,
    map_area_color: draft.mapAreaColor ? normalizeBrandColor(draft.mapAreaColor) : null,
    map_border_color: draft.mapBorderColor ? normalizeBrandColor(draft.mapBorderColor) : null,
    default_font_id: draft.defaultFontId,
    updated_at: new Date().toISOString(),
  };
}

export function validateBrandFontFile(
  file: Pick<File, 'name' | 'size' | 'type'>,
): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!SUPPORTED_FONT_EXTENSIONS.has(extension) && !SUPPORTED_FONT_MEDIA_TYPES.has(file.type)) {
    return 'Unsupported font file. Use WOFF2, WOFF, TTF, or OTF.';
  }
  if (file.size > BRAND_FONT_MAX_BYTES) {
    return 'Font file exceeds the 10MB size limit.';
  }
  return null;
}

/**
 * Browsers often leave `File.type` empty, or report `font/sfnt` /
 * `application/octet-stream` for TTF/OTF. The Storage bucket only allows a
 * fixed MIME whitelist, so map from extension when the browser type is unusable.
 */
export function resolveBrandFontMediaType(file: Pick<File, 'name' | 'type'>): string {
  if (SUPPORTED_FONT_MEDIA_TYPES.has(file.type)) {
    return file.type;
  }
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return FONT_MEDIA_TYPE_BY_EXTENSION[extension] ?? file.type;
}

export function buildBrandFontStoragePath(input: {
  userId: string;
  brandId: string;
  fontId: string;
  weight: number;
  style: BrandFontStyle;
  extension: string;
}): string {
  return `${input.userId}/${input.brandId}/${input.fontId}/${input.weight}-${input.style}.${input.extension}`;
}

export function buildDuplicateBrandDraft(source: ResolvedBrand): DuplicateBrandDraft {
  const fonts = source.fonts.filter((font) => font.source !== 'upload');
  const defaultFontId =
    source.defaultFont && source.defaultFont.source !== 'upload' ? source.defaultFont.id : null;
  return {
    name: `${source.name} copy`,
    guidelines: structuredClone(source.guidelines),
    brandColors: [...source.brandColors],
    chartExtensionColors: [...source.chartExtensionColors],
    chartFonts: { ...source.chartFonts },
    textColor: source.textColor,
    shapeColor: source.shapeColor,
    mapAreaColor: source.mapAreaColor,
    mapBorderColor: source.mapBorderColor,
    defaultFontId,
    fonts,
    skippedUploadedFonts: fonts.length !== source.fonts.length,
  };
}

export async function listBrands(): Promise<ResolvedBrand[]> {
  const userId = await requireUserId();
  const [brandsResult, fontsResult] = await Promise.all([
    supabase!
      .from('brands')
      .select(BRAND_SELECT)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
    supabase!
      .from('brand_fonts')
      .select(BRAND_FONT_SELECT)
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
  ]);
  if (brandsResult.error) {
    throw new Error(`Failed to list brands: ${brandsResult.error.message}`);
  }
  if (fontsResult.error) {
    throw new Error(`Failed to list brand fonts: ${fontsResult.error.message}`);
  }
  const fontRows = (fontsResult.data ?? []) as BrandFontRow[];
  return ((brandsResult.data ?? []) as BrandRow[]).map((row) => mapBrandRow(row, fontRows));
}

export async function createBrand(draft: BrandDraft): Promise<ResolvedBrand> {
  const userId = await requireUserId();
  const { data, error } = await supabase!
    .from('brands')
    .insert(rowFromDraft(userId, { ...draft, defaultFontId: null }))
    .select(BRAND_SELECT)
    .single();
  if (error || !data) {
    throw new Error(`Failed to create brand: ${error?.message ?? 'No row returned.'}`);
  }
  return mapBrandRow(data as BrandRow, []);
}

export async function updateBrand(id: string, draft: BrandDraft): Promise<ResolvedBrand> {
  const userId = await requireUserId();
  const { data, error } = await supabase!
    .from('brands')
    .update(rowFromDraft(userId, draft))
    .eq('id', id)
    .eq('user_id', userId)
    .select(BRAND_SELECT)
    .single();
  if (error || !data) {
    throw new Error(`Failed to update brand: ${error?.message ?? 'No row returned.'}`);
  }

  const { data: fonts, error: fontsError } = await supabase!
    .from('brand_fonts')
    .select(BRAND_FONT_SELECT)
    .eq('brand_id', id)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (fontsError) {
    throw new Error(`Failed to list brand fonts: ${fontsError.message}`);
  }
  return mapBrandRow(data as BrandRow, (fonts ?? []) as BrandFontRow[]);
}

export async function addPlatformBrandFont(input: {
  brandId: string;
  family: string;
  value: string;
  source: Exclude<BrandFontSource, 'upload'>;
}): Promise<BrandFont> {
  const userId = await requireUserId();
  const { data, error } = await supabase!
    .from('brand_fonts')
    .insert({
      brand_id: input.brandId,
      user_id: userId,
      family: input.family,
      value: input.value,
      source: input.source,
      faces: [],
    })
    .select(BRAND_FONT_SELECT)
    .single();
  if (error || !data) {
    throw new Error(`Failed to add brand font: ${error?.message ?? 'No row returned.'}`);
  }
  return mapFontRow(data as BrandFontRow);
}

export async function uploadBrandFontFace(input: {
  brandId: string;
  family: string;
  value: string;
  weight: number;
  style: BrandFontStyle;
  file: File;
  existingFont?: BrandFont;
}): Promise<BrandFont> {
  const validationError = validateBrandFontFile(input.file);
  if (validationError) {
    throw new Error(validationError);
  }
  const mediaType = resolveBrandFontMediaType(input.file);
  if (!SUPPORTED_FONT_MEDIA_TYPES.has(mediaType)) {
    throw new Error('Unsupported font file. Use WOFF2, WOFF, TTF, or OTF.');
  }
  const userId = await requireUserId();
  const fontId = input.existingFont?.id ?? crypto.randomUUID();
  const extension = input.file.name.split('.').pop()?.toLowerCase() ?? 'woff2';
  const storagePath = buildBrandFontStoragePath({
    userId,
    brandId: input.brandId,
    fontId,
    weight: input.weight,
    style: input.style,
    extension,
  });
  const { error: uploadError } = await supabase!.storage
    .from(BRAND_FONTS_BUCKET)
    .upload(storagePath, input.file, { contentType: mediaType, upsert: false });
  if (uploadError) {
    throw new Error(`Failed to upload brand font: ${uploadError.message}`);
  }

  const nextFace: BrandFontFace = {
    weight: input.weight,
    style: input.style,
    bucket: BRAND_FONTS_BUCKET,
    storagePath,
    mediaType,
    byteSize: input.file.size,
  };
  const faces = [
    ...(input.existingFont?.faces ?? []).filter(
      (face) => face.weight !== input.weight || face.style !== input.style,
    ),
    nextFace,
  ];
  const row = {
    id: fontId,
    brand_id: input.brandId,
    user_id: userId,
    family: input.family,
    value: input.value,
    source: 'upload' as const,
    faces,
  };
  // Prefer insert/update over upsert so a unique (brand_id, family) collision
  // cannot silently no-op when the client-generated id is new.
  const write = input.existingFont
    ? supabase!
        .from('brand_fonts')
        .update({ faces, value: input.value })
        .eq('id', input.existingFont.id)
        .eq('user_id', userId)
        .select(BRAND_FONT_SELECT)
        .single()
    : supabase!.from('brand_fonts').insert(row).select(BRAND_FONT_SELECT).single();
  const { data, error } = await write;
  if (error || !data) {
    await supabase!.storage.from(BRAND_FONTS_BUCKET).remove([storagePath]);
    throw new Error(`Failed to record brand font: ${error?.message ?? 'No row returned.'}`);
  }
  return mapFontRow(data as BrandFontRow);
}

export async function removeBrandFont(fontId: string): Promise<void> {
  const userId = await requireUserId();
  const { error } = await supabase!
    .from('brand_fonts')
    .delete()
    .eq('id', fontId)
    .eq('user_id', userId);
  if (error) {
    throw new Error(`Failed to remove brand font: ${error.message}`);
  }
}

export async function deleteBrand(brandId: string): Promise<void> {
  const userId = await requireUserId();
  const { error } = await supabase!
    .from('brands')
    .delete()
    .eq('id', brandId)
    .eq('user_id', userId);
  if (error) {
    throw new Error(`Failed to delete brand: ${error.message}`);
  }
}

export async function duplicateBrand(
  source: ResolvedBrand,
): Promise<{ brand: ResolvedBrand; skippedUploadedFonts: boolean }> {
  const duplicate = buildDuplicateBrandDraft(source);
  let brand = await createBrand({ ...duplicate, defaultFontId: null });
  const fontIdMap = new Map<string, string>();

  for (const font of duplicate.fonts) {
    const createdFont = await addPlatformBrandFont({
      brandId: brand.id,
      family: font.family,
      value: font.value,
      source: font.source as Exclude<BrandFontSource, 'upload'>,
    });
    fontIdMap.set(font.id, createdFont.id);
    brand = { ...brand, fonts: [...brand.fonts, createdFont] };
  }

  const nextDefaultFontId = duplicate.defaultFontId
    ? (fontIdMap.get(duplicate.defaultFontId) ?? null)
    : null;
  if (nextDefaultFontId) {
    brand = await updateBrand(brand.id, {
      ...duplicate,
      defaultFontId: nextDefaultFontId,
    });
  }

  return { brand, skippedUploadedFonts: duplicate.skippedUploadedFonts };
}
