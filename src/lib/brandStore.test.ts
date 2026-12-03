import { describe, expect, it } from 'vitest';
import type { ResolvedBrand } from './brandModel';
import {
  BRAND_FONT_MAX_BYTES,
  buildBrandFontStoragePath,
  buildDuplicateBrandDraft,
  resolveBrandFontMediaType,
  validateBrandFontFile,
} from './brandStore';

const baseBrand: ResolvedBrand = {
  kind: 'custom',
  id: 'brand-1',
  name: 'Acme',
  guidelines: { industry: 'Retail' },
  fonts: [
    {
      id: 'font-google',
      family: 'Inter',
      value: '"Inter", sans-serif',
      source: 'google',
      faces: [],
    },
    {
      id: 'font-upload',
      family: 'Acme Sans',
      value: '"Acme Sans", sans-serif',
      source: 'upload',
      faces: [],
    },
  ],
  defaultFont: null,
  brandColors: ['#112233'],
  chartExtensionColors: ['#445566'],
  chartFonts: {
    title: '"Playfair Display", serif',
    legend: '"Inter", sans-serif',
  },
  textColor: '#112233',
  shapeColor: '#112233',
  mapAreaColor: '#e8eef8',
  mapBorderColor: '#9aadc8',
};

describe('brand font validation', () => {
  it('accepts supported files under 10 MB', () => {
    expect(
      validateBrandFontFile({
        name: 'Acme.woff2',
        size: BRAND_FONT_MAX_BYTES,
        type: 'font/woff2',
      }),
    ).toBeNull();
  });

  it('rejects unsupported and oversized files', () => {
    expect(
      validateBrandFontFile({ name: 'Acme.exe', size: 10, type: 'application/octet-stream' }),
    ).toBe('Unsupported font file. Use WOFF2, WOFF, TTF, or OTF.');
    expect(
      validateBrandFontFile({
        name: 'Acme.ttf',
        size: BRAND_FONT_MAX_BYTES + 1,
        type: 'font/ttf',
      }),
    ).toBe('Font file exceeds the 10MB size limit.');
  });

  it('builds a user-scoped stable storage path', () => {
    expect(
      buildBrandFontStoragePath({
        userId: 'user-1',
        brandId: 'brand-1',
        fontId: 'font-1',
        weight: 700,
        style: 'italic',
        extension: 'woff2',
      }),
    ).toBe('user-1/brand-1/font-1/700-italic.woff2');
  });
});

describe('resolveBrandFontMediaType', () => {
  it('keeps browser types that Storage already allows', () => {
    expect(resolveBrandFontMediaType({ name: 'Acme.woff2', type: 'font/woff2' })).toBe(
      'font/woff2',
    );
    expect(
      resolveBrandFontMediaType({ name: 'Acme.ttf', type: 'application/x-font-ttf' }),
    ).toBe('application/x-font-ttf');
  });

  it('maps extension when browser type is empty, sfnt, or octet-stream', () => {
    expect(resolveBrandFontMediaType({ name: 'Acme.ttf', type: '' })).toBe('font/ttf');
    expect(resolveBrandFontMediaType({ name: 'Acme.otf', type: 'font/sfnt' })).toBe('font/otf');
    expect(
      resolveBrandFontMediaType({ name: 'Acme.woff', type: 'application/octet-stream' }),
    ).toBe('font/woff');
    expect(resolveBrandFontMediaType({ name: 'Acme.WOFF2', type: '' })).toBe('font/woff2');
  });
});

describe('buildDuplicateBrandDraft', () => {
  it('excludes uploaded fonts and clears an uploaded default font', () => {
    const source = { ...baseBrand, defaultFont: baseBrand.fonts[1] };
    const duplicate = buildDuplicateBrandDraft(source);
    expect(duplicate.fonts.map((font) => font.id)).toEqual(['font-google']);
    expect(duplicate.defaultFontId).toBeNull();
    expect(duplicate.skippedUploadedFonts).toBe(true);
    expect(duplicate.mapAreaColor).toBe('#e8eef8');
    expect(duplicate.mapBorderColor).toBe('#9aadc8');
    expect(duplicate.chartFonts).toEqual({
      title: '"Playfair Display", serif',
      legend: '"Inter", sans-serif',
    });
  });

  it('preserves a platform default font', () => {
    const source = { ...baseBrand, defaultFont: baseBrand.fonts[0] };
    const duplicate = buildDuplicateBrandDraft(source);
    expect(duplicate.defaultFontId).toBe('font-google');
  });
});
