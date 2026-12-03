import { describe, expect, it } from 'vitest';
import * as supabaseAdmin from '../../../api/_lib/supabaseAdmin';
import { MAX_ATTACHMENT_BYTES, MAX_GENERATE_INPUT_CHARS } from './constants';
import { GenerationError } from './errors';
import * as generationArtifacts from './generationArtifacts';
import type { BrandPromptPayload } from './types';
import {
  buildGenerationBlueprintPath,
  buildGenerationInputPath,
  buildGenerationPagePath,
  deserializeGenerateInput,
  serializeGenerateInput,
} from './workflowPayload';

function validSerializedInput(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    aspectRatio: '2:3',
    files: [],
    languageId: 'en',
    languageLabel: 'English',
    pageCount: 1,
    prompt: 'Create a poster',
    ...overrides,
  });
}

function validStructuredBrand(): BrandPromptPayload {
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

describe('workflowPayload', () => {
  it('round-trips uploaded file buffers through JSON storage', () => {
    const input = {
      aspectRatio: '2:3',
      files: [{ buffer: Buffer.from('name,value\nA,1'), name: 'data.csv' }],
      languageId: 'en',
      languageLabel: 'English',
      pageCount: 1 as const,
      prompt: 'Create an age distribution poster',
    };

    const restored = deserializeGenerateInput(serializeGenerateInput(input));

    expect(restored).toEqual(input);
    expect(Buffer.isBuffer(restored.files[0]?.buffer)).toBe(true);
  });

  it('round-trips the complete CreatePage brand payload', () => {
    const input = {
      aspectRatio: '2:3',
      brand: validStructuredBrand(),
      files: [],
      languageId: 'en',
      languageLabel: 'English',
      pageCount: 1 as const,
      prompt: 'Create a poster',
    };

    expect(deserializeGenerateInput(serializeGenerateInput(input))).toEqual(input);
  });

  it.each([
    ['a missing required field', { ...validStructuredBrand(), chartFonts: undefined }],
    ['an unknown field', { ...validStructuredBrand(), unexpected: true }],
    [
      'an invalid nested face',
      {
        ...validStructuredBrand(),
        fonts: [
          {
            ...validStructuredBrand().fonts[0],
            faces: [{ ...validStructuredBrand().fonts[0]!.faces[0], weight: '400' }],
          },
        ],
      },
    ],
  ])('rejects structured brand with %s during deserialization', (_label, brand) => {
    expect(() => deserializeGenerateInput(validSerializedInput({ brand }))).toThrow(
      expect.objectContaining({
        code: 'PARSE_FAILED',
        message: 'Invalid generation input.',
      }),
    );
  });

  it('rejects a structured brand whose serialized JSON exceeds 20,000 characters', () => {
    const brand = {
      ...validStructuredBrand(),
      fonts: Array.from({ length: 40 }, (_, index) => ({
        id: `font-${index}`,
        family: 'f'.repeat(200),
        value: 'v'.repeat(400),
        source: 'system',
        faces: [],
      })),
    };
    expect(JSON.stringify(brand).length).toBeGreaterThan(20_000);

    expect(() => deserializeGenerateInput(validSerializedInput({ brand }))).toThrow(
      expect.objectContaining({
        code: 'PARSE_FAILED',
        message: 'Invalid generation input.',
      }),
    );
  });

  it.each([
    ['a malformed base64 buffer', { files: [{ base64: '%%%not-base64%%%', name: 'data.txt' }] }],
    ['missing files', { files: undefined }],
    [
      'an oversized file',
      {
        files: [
          {
            base64: Buffer.alloc(MAX_ATTACHMENT_BYTES + 1).toString('base64'),
            name: 'large.txt',
          },
        ],
      },
    ],
    ['an invalid artboard', { artboard: { height: 1080, width: 50_001 } }],
  ])('rejects %s during strict deserialization', (_label, overrides) => {
    expect(() => deserializeGenerateInput(validSerializedInput(overrides))).toThrow(GenerationError);
  });

  it.each(['null', '[]', '"payload"'])('rejects non-object payload %s', (payload) => {
    expect(() => deserializeGenerateInput(payload)).toThrow(GenerationError);
  });

  it('rejects prompt plus deserialized file content beyond 500,000 characters', () => {
    const prompt = 'p'.repeat(100_000);
    const fileContent = 'f'.repeat(MAX_GENERATE_INPUT_CHARS - prompt.length + 1);

    expect(() =>
      deserializeGenerateInput(
        validSerializedInput({
          files: [{ base64: Buffer.from(fileContent).toString('base64'), name: 'notes.txt' }],
          prompt,
        }),
      ),
    ).toThrow(
      expect.objectContaining({
        code: 'INPUT_TOO_LARGE',
        message: 'Input is too large. Please remove unrelated content and keep only the important data.',
      }),
    );
  });

  it('builds deterministic private storage paths', () => {
    expect(buildGenerationInputPath('user-1', 'job-1')).toBe(
      'user-1/generation-jobs/job-1/input.json',
    );
    expect(buildGenerationPagePath('user-1', 'job-1', 2)).toBe(
      'user-1/generation-jobs/job-1/pages/2.json',
    );
    expect(buildGenerationBlueprintPath('user-1', 'job-1', 2)).toBe(
      'user-1/generation-jobs/job-1/blueprints/page-2.png',
    );
  });

  it('selects the dedicated artifact bucket and only adds legacy fallback when requested', () => {
    const exports = generationArtifacts as typeof generationArtifacts & {
      generationInputReadBuckets?: (allowLegacyFallback?: boolean) => string[];
    };
    const adminExports = supabaseAdmin as typeof supabaseAdmin & {
      GENERATION_ARTIFACTS_BUCKET?: string;
    };

    expect(adminExports.GENERATION_ARTIFACTS_BUCKET).toBe('generation-artifacts');
    expect(exports.generationInputReadBuckets?.()).toEqual(['generation-artifacts']);
    expect(exports.generationInputReadBuckets?.(true)).toEqual([
      'generation-artifacts',
      'canvas-documents',
    ]);
  });

  it('allows legacy fallback only for a missing artifact', () => {
    const exports = generationArtifacts as typeof generationArtifacts & {
      isStorageObjectMissing?: (error: unknown) => boolean;
    };

    expect(exports.isStorageObjectMissing).toBeTypeOf('function');
    expect(exports.isStorageObjectMissing?.({ statusCode: '404' })).toBe(true);
    expect(exports.isStorageObjectMissing?.({ code: 'not_found' })).toBe(true);
    expect(exports.isStorageObjectMissing?.({ statusCode: '500' })).toBe(false);
    expect(exports.isStorageObjectMissing?.({ code: 'AccessDenied' })).toBe(false);
  });
});
