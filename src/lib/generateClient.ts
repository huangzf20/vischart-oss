import { authHeaders } from './apiAuth';
import type { CanvasDocument } from './canvasModel';
import { applyCreditsHeader } from './creditsStore';
import { GenerationError, isGenerationError } from './generation/errors';
import type {
  BrandPromptPayload,
  GenerationErrorCode,
  GenerateResult,
  StartGenerationResult,
} from './generation/types';

export type { GenerationErrorCode, GenerateResult, StartGenerationResult } from './generation/types';
export { GenerationError, isGenerationError };

const generationErrorCodes = new Set<GenerationErrorCode>([
  'CHART_RESOLUTION_FAILED',
  'FILE_TOO_LARGE',
  'GENERATION_FAILED',
  'IMAGE_FAILED',
  'INPUT_TOO_LARGE',
  'LLM_FAILED',
  'NO_INPUT',
  'PARSE_FAILED',
  'UNSUPPORTED_FILE_TYPE',
]);

function normalizeGenerationErrorCode(code: unknown): GenerationErrorCode {
  return typeof code === 'string' && generationErrorCodes.has(code as GenerationErrorCode)
    ? (code as GenerationErrorCode)
    : 'GENERATION_FAILED';
}

async function readStartGenerationResponse(
  response: Response,
  scope: string,
): Promise<StartGenerationResult> {
  applyCreditsHeader(response);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    console.error(`[generateClient] Failed to parse ${scope} response JSON`, {
      error,
      status: response.status,
      statusText: response.statusText,
    });
    throw new GenerationError(
      'GENERATION_FAILED',
      'Generation response was not valid JSON.',
      response.status,
    );
  }

  if (!response.ok) {
    console.error(`[generateClient] ${scope} returned an error response`, {
      status: response.status,
      statusText: response.statusText,
      payload,
    });
    const errorPayload =
      payload && typeof payload === 'object' ? (payload as { code?: string; message?: string }) : {};
    throw new GenerationError(
      normalizeGenerationErrorCode(errorPayload.code),
      errorPayload.message ?? 'Generation failed.',
      response.status,
    );
  }

  const result = payload as Partial<StartGenerationResult>;
  if (!result.jobId || !result.projectId) {
    throw new GenerationError(
      'GENERATION_FAILED',
      'Generation response did not include job identifiers.',
      response.status,
    );
  }

  return {
    jobId: result.jobId,
    projectId: result.projectId,
    ...(result.runId ? { runId: result.runId } : {}),
  };
}

async function fetchCompose(
  url: string,
  init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> },
): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: await authHeaders(init.headers),
  });
}

/**
 * Enqueue an async generation job. Returns immediately with job/project ids.
 * Author: Mike
 */
export async function startGeneration(form: FormData): Promise<StartGenerationResult> {
  const response = await fetchCompose('/api/generate', {
    method: 'POST',
    body: form,
  });

  return readStartGenerationResponse(response, '/api/generate');
}

/**
 * Re-run a failed AI Compose job on the same project using the stored input.
 * Author: Mike
 */
export async function retryGeneration(projectId: string): Promise<StartGenerationResult> {
  const response = await fetchCompose(
    `/api/projects/${encodeURIComponent(projectId)}/regenerate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
  );

  return readStartGenerationResponse(response, '/api/projects/:id/regenerate');
}

/** @deprecated Prefer startGeneration for async jobs. Kept for type exports. */
export type GenerateCanvasDraftResult = GenerateResult;

export function buildGenerateFormData(input: {
  artboard?: { height: number; width: number };
  aspectRatio: string;
  brand?: BrandPromptPayload;
  brandId?: string;
  brandKind?: 'custom' | 'preset';
  files: File[];
  languageId: string;
  languageLabel: string;
  pageCount: number | 'auto';
  prompt: string;
  styleId?: string;
  templateId?: string;
}): FormData {
  const form = new FormData();
  form.append('prompt', input.prompt);
  form.append('languageId', input.languageId);
  form.append('languageLabel', input.languageLabel);
  form.append('pageCount', String(input.pageCount));
  form.append('aspectRatio', input.aspectRatio);
  if (input.brand) {
    form.append('brand', JSON.stringify(input.brand));
  }
  if (input.brandKind && input.brandId) {
    form.append('brandKind', input.brandKind);
    form.append('brandId', input.brandId);
  }

  if (input.artboard) {
    form.append('artboardWidth', String(input.artboard.width));
    form.append('artboardHeight', String(input.artboard.height));
  }

  if (input.styleId) {
    form.append('styleId', input.styleId);
  }

  if (input.templateId) {
    form.append('templateId', input.templateId);
  }

  for (const file of input.files) {
    form.append('files', file, file.name);
  }

  return form;
}

export type StoredCanvasDocument = CanvasDocument;
