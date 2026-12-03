import { z } from 'zod';
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_NAME_CHARS,
  MAX_ATTACHMENTS,
} from './constants';
import { GenerationError } from './errors';
import { parseGenerateInput } from './generateInputValidation';
import type { GenerateInput } from './types';

type SerializedGenerateInput = Omit<GenerateInput, 'files'> & {
  files: Array<{ base64: string; name: string }>;
};

export function serializeGenerateInput(input: GenerateInput): string {
  const validated = parseGenerateInput(input);
  const payload: SerializedGenerateInput = {
    ...validated,
    files: validated.files.map((file) => ({
      base64: file.buffer.toString('base64'),
      name: file.name,
    })),
  };

  return JSON.stringify(payload);
}

const MAX_ATTACHMENT_BASE64_CHARS = Math.ceil(MAX_ATTACHMENT_BYTES / 3) * 4;
const BASE64_PATTERN =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const serializedFilesSchema = z
  .array(
    z
      .object({
        base64: z
          .string()
          .max(MAX_ATTACHMENT_BASE64_CHARS)
          .refine((value) => BASE64_PATTERN.test(value)),
        name: z.string().min(1).max(MAX_ATTACHMENT_NAME_CHARS),
      })
      .strict(),
  )
  .max(MAX_ATTACHMENTS);

function invalidSerializedInput(): GenerationError {
  return new GenerationError('PARSE_FAILED', 'Invalid generation input.', 400);
}

export function deserializeGenerateInput(payload: string): GenerateInput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    throw invalidSerializedInput();
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw invalidSerializedInput();
  }

  const record = parsed as Record<string, unknown>;
  const filesResult = serializedFilesSchema.safeParse(record.files);
  if (!filesResult.success) {
    throw invalidSerializedInput();
  }

  return parseGenerateInput({
    ...record,
    files: filesResult.data.map((file) => ({
      buffer: Buffer.from(file.base64, 'base64'),
      name: file.name,
    })),
  });
}

export function buildGenerationInputPath(userId: string, jobId: string): string {
  return `${userId}/generation-jobs/${jobId}/input.json`;
}

export function buildGenerationContextPath(userId: string, jobId: string): string {
  return `${userId}/generation-jobs/${jobId}/context.json`;
}

export function buildGenerationPagePath(
  userId: string,
  jobId: string,
  pageNumber: number,
): string {
  return `${userId}/generation-jobs/${jobId}/pages/${pageNumber}.json`;
}

/** Full-page design blueprint PNG (temporary, deleted after compose). */
export function buildGenerationBlueprintPath(
  userId: string,
  jobId: string,
  pageNumber: number,
): string {
  return `${userId}/generation-jobs/${jobId}/blueprints/page-${pageNumber}.png`;
}

/** CanvasDraft JSON for one page before assets are baked. */
export function buildGenerationDraftPath(
  userId: string,
  jobId: string,
  pageNumber: number,
): string {
  return `${userId}/generation-jobs/${jobId}/drafts/page-${pageNumber}.json`;
}

export function buildGenerationJobPrefix(userId: string, jobId: string): string {
  return `${userId}/generation-jobs/${jobId}/`;
}
