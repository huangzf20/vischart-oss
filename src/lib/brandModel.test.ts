import { describe, expect, it } from 'vitest';
import {
  appendUniqueBrandColors,
  brandConfigurationCount,
  brandGuidelinesToText,
  normalizeBrandChartFonts,
  normalizeBrandColor,
  replaceBrandFont,
  resolveChartPalette,
  type BrandFont,
  type ResolvedBrand,
} from './brandModel';

function makeBrand(overrides: Partial<ResolvedBrand> = {}): ResolvedBrand {
  return {
    kind: 'custom',
    id: 'brand-1',
    name: 'Acme',
    guidelines: {},
    fonts: [],
    defaultFont: null,
    brandColors: [],
    chartExtensionColors: [],
    chartFonts: {},
    textColor: null,
    shapeColor: null,
    mapAreaColor: null,
    mapBorderColor: null,
    ...overrides,
  };
}

describe('normalizeBrandChartFonts', () => {
  it('keeps known non-empty roles and drops the rest', () => {
    expect(
      normalizeBrandChartFonts({
        title: '  "Inter", sans-serif  ',
        valueLabel: '',
        xAxis: 'Axis',
        mystery: 'nope',
        legend: null,
      }),
    ).toEqual({
      title: '"Inter", sans-serif',
      xAxis: 'Axis',
    });
  });

  it('returns an empty object for invalid payloads', () => {
    expect(normalizeBrandChartFonts(null)).toEqual({});
    expect(normalizeBrandChartFonts([])).toEqual({});
    expect(normalizeBrandChartFonts('title')).toEqual({});
  });
});

describe('brand colors', () => {
  it('normalizes supported solid hex colors', () => {
    expect(normalizeBrandColor('#ABC')).toBe('#aabbcc');
    expect(normalizeBrandColor('#A1B2C3')).toBe('#a1b2c3');
    expect(normalizeBrandColor('rgb(0, 0, 0)')).toBeNull();
  });

  it('appends unique colors without reordering', () => {
    expect(appendUniqueBrandColors(['#aabbcc'], ['#ABC', '#112233', '#112233'])).toEqual([
      '#aabbcc',
      '#112233',
    ]);
  });
});

describe('resolveChartPalette', () => {
  it('uses brand colors, extended colors, then stable generated colors', () => {
    const brand = makeBrand({
      brandColors: ['#111111', '#222222'],
      chartExtensionColors: ['#222222', '#333333'],
    });

    expect(resolveChartPalette(brand, 4, () => '#abcdef')).toEqual([
      '#111111',
      '#222222',
      '#333333',
      '#abcdef',
    ]);
  });

  it('does not require a complete brand configuration', () => {
    expect(resolveChartPalette(makeBrand(), 0)).toEqual([]);
    expect(brandConfigurationCount(makeBrand())).toBe(0);
  });
});

describe('brandConfigurationCount', () => {
  it('counts guidelines, fonts, colors, and chart independently', () => {
    const brand = makeBrand({
      guidelines: { industry: 'Finance' },
      fonts: [
        {
          id: 'font-1',
          family: 'Inter',
          value: '"Inter", sans-serif',
          source: 'google',
          faces: [],
        },
      ],
      defaultFont: {
        id: 'font-1',
        family: 'Inter',
        value: '"Inter", sans-serif',
        source: 'google',
        faces: [],
      },
      brandColors: ['#111111'],
      chartExtensionColors: ['#222222'],
    });

    expect(brandConfigurationCount(brand)).toBe(4);
  });
});

describe('replaceBrandFont', () => {
  const base: BrandFont = {
    id: 'font-1',
    family: 'Acme Sans',
    value: '"Acme Sans", sans-serif',
    source: 'upload',
    faces: [],
  };

  it('appends a new font and replaces an existing id', () => {
    expect(replaceBrandFont([], base)).toEqual([base]);
    const updated = { ...base, faces: [{ weight: 400, style: 'normal' as const, bucket: 'brand-fonts' as const, storagePath: 'a', mediaType: 'font/ttf', byteSize: 10 }] };
    expect(replaceBrandFont([base], updated)).toEqual([updated]);
  });
});

describe('brandGuidelinesToText', () => {
  it('returns an empty string when nothing is configured', () => {
    expect(brandGuidelinesToText({})).toBe('');
  });

  it('flattens every structured field in reading order', () => {
    const text = brandGuidelinesToText({
      industry: 'Fintech',
      audience: 'Finance teams',
      values: [{ name: 'Trust', note: 'never overstate' }, { name: 'Clarity' }],
      style: 'Clean geometric layouts',
      notes: 'Avoid stock photography',
    });

    expect(text).toBe(
      [
        'Fintech',
        'Finance teams',
        'Trust: never overstate, Clarity',
        'Clean geometric layouts',
        'Avoid stock photography',
      ].join('\n'),
    );
  });

  it('skips blank fields instead of leaving empty lines', () => {
    expect(brandGuidelinesToText({ industry: '  ', notes: 'Only notes' })).toBe('Only notes');
  });
});
