import { z } from 'zod';
import { aspectRatioOptions, languageOptions, styleOptions } from '../../data/composerOptions';
import { appendUniqueBrandColors, normalizeBrandColor } from '../brandModel';
import { assertGenerateInputCharLimit } from './assertGenerateInputCharLimit';
import {
  MAX_ARTBOARD_AREA_PX,
  MAX_ARTBOARD_ASPECT_RATIO,
  MAX_ARTBOARD_DIMENSION_PX,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_NAME_CHARS,
  MAX_ATTACHMENTS,
  MAX_GENERATE_INPUT_CHARS,
  SUPPORTED_ATTACHMENT_EXTENSIONS,
} from './constants';
import { GenerationError } from './errors';
import type { BrandPromptPayload, GenerateInput } from './types';

const aspectRatios = new Set(aspectRatioOptions.map((option) => option.value));
const languageById = new Map(languageOptions.map((option) => [option.id, option.label]));
const languageLabels = new Set(languageOptions.map((option) => option.label));
const styleIds = new Set(styleOptions.map((option) => option.value));
export const MAX_BRAND_PROMPT_JSON_CHARS = 20_000;

const boundedIdSchema = z.string().trim().min(1).max(128);
const strictTextSchema = (maxLength: number) =>
  z
    .string()
    .max(maxLength)
    .refine((value) => value.trim().length > 0)
    .transform((value) => value.trim());
const brandColorSchema = z
  .string()
  .max(64)
  .refine((value) => normalizeBrandColor(value) !== null)
  .transform((value) => normalizeBrandColor(value)!);
const brandGuidelineValueSchema = z
  .object({
    name: strictTextSchema(120),
    note: strictTextSchema(300).optional(),
  })
  .strict();
const brandGuidelinesSchema = z
  .object({
    industry: strictTextSchema(500).optional(),
    audience: strictTextSchema(1_000).optional(),
    style: strictTextSchema(1_000).optional(),
    notes: strictTextSchema(2_000).optional(),
    values: z.array(brandGuidelineValueSchema).max(20).optional(),
  })
  .strict();
const brandFontFaceSchema = z
  .object({
    weight: z.number().finite().int().min(1).max(1_000),
    style: z.enum(['italic', 'normal']),
    bucket: z.literal('brand-fonts'),
    storagePath: strictTextSchema(500),
    mediaType: strictTextSchema(120),
    byteSize: z.number().finite().int().nonnegative(),
  })
  .strict();
const brandFontSchema = z
  .object({
    id: strictTextSchema(120),
    family: strictTextSchema(200),
    value: strictTextSchema(400),
    source: z.enum(['system', 'google', 'upload']),
    faces: z.array(brandFontFaceSchema).max(20),
  })
  .strict();
const brandChartFontsSchema = z
  .object({
    title: strictTextSchema(400).optional(),
    valueLabel: strictTextSchema(400).optional(),
    xAxis: strictTextSchema(400).optional(),
    yAxis: strictTextSchema(400).optional(),
    legend: strictTextSchema(400).optional(),
  })
  .strict();
const strictBrandPromptPayloadSchema = z
  .object({
    name: strictTextSchema(120),
    guidelines: brandGuidelinesSchema,
    defaultFontFamily: strictTextSchema(400).nullable(),
    brandColors: z.array(brandColorSchema).max(50),
    chartExtensionColors: z.array(brandColorSchema).max(50),
    chartFonts: brandChartFontsSchema,
    textColor: brandColorSchema.nullable(),
    shapeColor: brandColorSchema.nullable(),
    mapAreaColor: brandColorSchema.nullable(),
    mapBorderColor: brandColorSchema.nullable(),
    fonts: z.array(brandFontSchema).max(40),
  })
  .strict();
const artboardDimensionSchema = z
  .number()
  .finite()
  .int()
  .positive()
  .max(MAX_ARTBOARD_DIMENSION_PX);
const fileSchema = z
  .object({
    buffer: z.custom<Buffer>((value) => Buffer.isBuffer(value)),
    name: z.string().min(1).max(MAX_ATTACHMENT_NAME_CHARS),
  })
  .strict();

const generateInputSchema = z
  .object({
    artboard: z
      .object({
        height: artboardDimensionSchema,
        width: artboardDimensionSchema,
      })
      .strict()
      .superRefine((artboard, context) => {
        if (artboard.width * artboard.height > MAX_ARTBOARD_AREA_PX) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Artboard area is too large.',
          });
        }
        if (
          Math.max(artboard.width, artboard.height) /
            Math.min(artboard.width, artboard.height) >
          MAX_ARTBOARD_ASPECT_RATIO
        ) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Artboard aspect ratio is too extreme.',
          });
        }
      })
      .optional(),
    aspectRatio: z.string().refine((value) => aspectRatios.has(value)),
    brand: strictBrandPromptPayloadSchema.optional(),
    brandId: boundedIdSchema.optional(),
    brandKind: z.enum(['custom', 'preset']).optional(),
    files: z.array(fileSchema).max(MAX_ATTACHMENTS),
    languageId: z.string().refine((value) => languageById.has(value)),
    languageLabel: z.string().refine((value) => languageLabels.has(value)),
    pageCount: z.union([z.literal('auto'), z.number().finite().int().min(1).max(12)]),
    prompt: z.string().max(MAX_GENERATE_INPUT_CHARS),
    styleId: z
      .string()
      .refine((value) => styleIds.has(value))
      .optional(),
    templateId: boundedIdSchema.optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (languageById.get(input.languageId) !== input.languageLabel) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Language id and label do not match.',
        path: ['languageLabel'],
      });
    }
    if (Boolean(input.brandId) !== Boolean(input.brandKind)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Brand id and kind must be provided together.',
        path: ['brandId'],
      });
    }
  });

function invalidGenerateInput(): GenerationError {
  return new GenerationError('PARSE_FAILED', 'Invalid generation input.', 400);
}

export function parseStrictBrandPromptPayload(value: unknown): BrandPromptPayload {
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw invalidGenerateInput();
  }
  if (!serialized || serialized.length > MAX_BRAND_PROMPT_JSON_CHARS) {
    throw invalidGenerateInput();
  }

  const parsed = strictBrandPromptPayloadSchema.safeParse(value);
  if (!parsed.success) {
    throw invalidGenerateInput();
  }
  return {
    ...parsed.data,
    brandColors: appendUniqueBrandColors([], parsed.data.brandColors),
    chartExtensionColors: appendUniqueBrandColors([], parsed.data.chartExtensionColors),
  };
}

export function parseRawBrandPromptPayload(raw: string): BrandPromptPayload {
  if (!raw || raw.length > MAX_BRAND_PROMPT_JSON_CHARS) {
    throw invalidGenerateInput();
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw invalidGenerateInput();
  }
  return parseStrictBrandPromptPayload(value);
}

function attachmentExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function assertFiles(files: GenerateInput['files']): void {
  if (files.length > MAX_ATTACHMENTS) {
    throw new GenerationError(
      'INPUT_TOO_LARGE',
      `Up to ${MAX_ATTACHMENTS} files can be uploaded.`,
      400,
    );
  }
  for (const file of files) {
    if (file.buffer.byteLength > MAX_ATTACHMENT_BYTES) {
      throw new GenerationError(
        'FILE_TOO_LARGE',
        `Each attachment must be ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB or smaller.`,
        413,
      );
    }
    if (
      file.name.includes('/') ||
      file.name.includes('\\') ||
      file.name.includes('\0') ||
      !SUPPORTED_ATTACHMENT_EXTENSIONS.has(attachmentExtension(file.name))
    ) {
      throw new GenerationError(
        'UNSUPPORTED_FILE_TYPE',
        'Use CSV, TSV, XLS, XLSX, JSON, TXT, or Markdown attachments.',
        400,
      );
    }
  }
}

export function parseGenerateInput(value: unknown): GenerateInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalidGenerateInput();
  }

  const parsed = generateInputSchema.safeParse(value);
  if (!parsed.success) {
    throw invalidGenerateInput();
  }

  const normalized = {
    ...parsed.data,
    ...(parsed.data.brand
      ? { brand: parseStrictBrandPromptPayload(parsed.data.brand) }
      : {}),
  };
  assertFiles(normalized.files);
  assertGenerateInputCharLimit(normalized);
  return normalized;
}
