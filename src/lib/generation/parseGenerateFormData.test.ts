import { describe, expect, it } from 'vitest';
import { flattenArtboardPresets, resolvePresetSize } from '../artboardPresets';
import {
  MAX_ARTBOARD_AREA_PX,
  MAX_ARTBOARD_DIMENSION_PX,
  MAX_GENERATE_INPUT_CHARS,
} from './constants';
import { GenerationError } from './errors';
import { parseGenerateFormData } from './parseGenerateFormData';

function validBrandPayload() {
  return {
    name: 'Acme',
    guidelines: {
      industry: 'Finance',
      audience: 'Operations leaders',
      style: 'Clear and direct',
      notes: 'Use concise language',
      values: [{ name: 'Trust', note: 'Be accurate' }],
    },
    defaultFontFamily: '"Inter", sans-serif',
    brandColors: ['#112233'],
    chartExtensionColors: ['#445566'],
    chartFonts: { title: '"Inter", sans-serif', legend: 'Arial' },
    textColor: '#112233',
    shapeColor: '#445566',
    mapAreaColor: null,
    mapBorderColor: '#778899',
    fonts: [
      {
        id: 'inter-upload',
        family: 'Inter',
        value: '"Inter", sans-serif',
        source: 'upload',
        faces: [
          {
            weight: 400,
            style: 'normal',
            bucket: 'brand-fonts',
            storagePath: 'user/brand/inter-400-normal.woff2',
            mediaType: 'font/woff2',
            byteSize: 12_345,
          },
        ],
      },
    ],
  };
}

describe('parseGenerateFormData', () => {
  it.each(['0', '13', '1.5', 'Infinity', 'NaN', 'garbage'])(
    'rejects invalid pageCount %s',
    async (pageCount) => {
      const form = new FormData();
      form.set('pageCount', pageCount);

      await expect(parseGenerateFormData(form)).rejects.toMatchObject({
        code: 'PARSE_FAILED',
        message: 'Invalid generation input.',
        status: 400,
      });
    },
  );

  it.each([
    ['auto', 'auto'],
    ['1', 1],
    ['12', 12],
  ] as const)('accepts pageCount %s', async (pageCount, expected) => {
    const form = new FormData();
    form.set('pageCount', pageCount);

    await expect(parseGenerateFormData(form)).resolves.toMatchObject({
      pageCount: expected,
    });
  });

  it.each([
    [50_000, 50_000],
    [1, 50_000],
    [12_001, 5_000],
    [12_000, 6_100],
  ])('rejects pathological artboard %sx%s', async (width, height) => {
    const form = new FormData();
    form.set('artboardWidth', String(width));
    form.set('artboardHeight', String(height));

    await expect(parseGenerateFormData(form)).rejects.toMatchObject({
      code: 'PARSE_FAILED',
      message: 'Invalid generation input.',
    });
  });

  it('accepts every existing artboard preset at the supported 300 DPI maximum', async () => {
    for (const preset of flattenArtboardPresets()) {
      const size = resolvePresetSize(preset, 300);
      const form = new FormData();
      form.set('artboardWidth', String(size.width));
      form.set('artboardHeight', String(size.height));

      await expect(parseGenerateFormData(form), preset.id).resolves.toMatchObject({
        artboard: { width: size.width, height: size.height },
      });
    }
  });

  it('keeps only modest headroom above the largest 300 DPI preset', () => {
    const sizes = flattenArtboardPresets().map((preset) => resolvePresetSize(preset, 300));
    const largestDimension = Math.max(
      ...sizes.flatMap((size) => [size.width, size.height]),
    );
    const largestArea = Math.max(...sizes.map((size) => size.width * size.height));

    expect(largestDimension).toBe(11_811);
    expect(largestArea).toBe(69_755_766);
    expect(MAX_ARTBOARD_DIMENSION_PX).toBeGreaterThanOrEqual(largestDimension);
    expect(MAX_ARTBOARD_DIMENSION_PX).toBeLessThanOrEqual(Math.ceil(largestDimension * 1.02));
    expect(MAX_ARTBOARD_AREA_PX).toBeGreaterThanOrEqual(largestArea);
    expect(MAX_ARTBOARD_AREA_PX).toBeLessThanOrEqual(Math.ceil(largestArea * 1.05));
  });

  it('rejects attachments beyond the four-file limit', async () => {
    const form = new FormData();
    for (let index = 0; index < 5; index += 1) {
      form.append('files', new File([String(index)], `data-${index}.txt`));
    }

    await expect(parseGenerateFormData(form)).rejects.toBeInstanceOf(GenerationError);
  });

  it('rejects prompt plus file content beyond 500,000 characters', async () => {
    const prompt = 'p'.repeat(100_000);
    const fileContent = 'f'.repeat(MAX_GENERATE_INPUT_CHARS - prompt.length + 1);
    const form = new FormData();
    form.set('prompt', prompt);
    form.append('files', new File([fileContent], 'notes.txt'));

    await expect(parseGenerateFormData(form)).rejects.toMatchObject({
      code: 'INPUT_TOO_LARGE',
      message: 'Input is too large. Please remove unrelated content and keep only the important data.',
    });
  });

  it('parses compose fields and uploaded files', async () => {
    const form = new FormData();
    form.set('prompt', 'Build a poster');
    form.set('languageId', 'en');
    form.set('languageLabel', 'English');
    form.set('pageCount', '1');
    form.set('aspectRatio', '2:3');
    form.set('artboardWidth', '720');
    form.set('artboardHeight', '1080');
    form.set('styleId', 'business');
    form.append('files', new File(['name,value\nA,1'], 'data.csv'));

    const input = await parseGenerateFormData(form);

    expect(input).toMatchObject({
      artboard: { height: 1080, width: 720 },
      aspectRatio: '2:3',
      languageId: 'en',
      languageLabel: 'English',
      pageCount: 1,
      prompt: 'Build a poster',
      styleId: 'business',
    });
    expect(input.files[0]?.name).toBe('data.csv');
    expect(input.files[0]?.buffer.toString()).toBe('name,value\nA,1');
  });

  it('parses a valid custom brand payload', async () => {
    const form = new FormData();
    form.set('brand', JSON.stringify(validBrandPayload()));

    const input = await parseGenerateFormData(form);
    expect(input.brand).toMatchObject({
      name: 'Acme',
      guidelines: { industry: 'Finance' },
      defaultFontFamily: '"Inter", sans-serif',
      brandColors: ['#112233'],
      chartExtensionColors: ['#445566'],
      chartFonts: { title: '"Inter", sans-serif', legend: 'Arial' },
      textColor: '#112233',
      shapeColor: '#445566',
      mapAreaColor: null,
      mapBorderColor: '#778899',
      fonts: validBrandPayload().fonts,
    });
  });

  it.each([
    ['malformed JSON', '{bad json'],
    ['an oversized payload', JSON.stringify({ name: 'Acme', notes: 'x'.repeat(20_001) })],
  ])('rejects brand with %s', async (_label, brand) => {
    const form = new FormData();
    form.set('brand', brand);

    await expect(parseGenerateFormData(form)).rejects.toMatchObject({
      code: 'PARSE_FAILED',
      message: 'Invalid generation input.',
      status: 400,
    });
  });

  it.each([
    ['a missing required field', { ...validBrandPayload(), fonts: undefined }],
    ['an unknown top-level key', { ...validBrandPayload(), unexpected: true }],
    ['an overlong name', { ...validBrandPayload(), name: 'x'.repeat(121) }],
    [
      'an unknown guidelines key',
      { ...validBrandPayload(), guidelines: { industry: 'Finance', unexpected: true } },
    ],
    [
      'too many guideline values',
      {
        ...validBrandPayload(),
        guidelines: {
          ...validBrandPayload().guidelines,
          values: Array.from({ length: 21 }, (_, index) => ({ name: `Value ${index}` })),
        },
      },
    ],
    ['an invalid color', { ...validBrandPayload(), brandColors: ['not-a-color'] }],
    [
      'an unknown chart font role',
      { ...validBrandPayload(), chartFonts: { title: 'Inter', unexpected: 'Arial' } },
    ],
    [
      'an invalid font source',
      {
        ...validBrandPayload(),
        fonts: [{ ...validBrandPayload().fonts[0], source: 'remote' }],
      },
    ],
    [
      'an invalid font face field type',
      {
        ...validBrandPayload(),
        fonts: [
          {
            ...validBrandPayload().fonts[0],
            faces: [{ ...validBrandPayload().fonts[0]!.faces[0], byteSize: '12345' }],
          },
        ],
      },
    ],
  ])('rejects brand payload with %s instead of filtering it', async (_label, brand) => {
    const form = new FormData();
    form.set('brand', JSON.stringify(brand));

    await expect(parseGenerateFormData(form)).rejects.toMatchObject({
      code: 'PARSE_FAILED',
      message: 'Invalid generation input.',
      status: 400,
    });
  });

  it('parses project brand binding fields', async () => {
    const form = new FormData();
    form.set('brandKind', 'preset');
    form.set('brandId', 'business');
    const input = await parseGenerateFormData(form);
    expect(input.brandKind).toBe('preset');
    expect(input.brandId).toBe('business');
  });
});
