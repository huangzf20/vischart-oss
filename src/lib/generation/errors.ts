import type { GenerationErrorCode } from './types';

const PUBLIC_GENERATION_ERROR_MESSAGES: Record<GenerationErrorCode, string> = {
  CHART_RESOLUTION_FAILED: 'Could not resolve chart data.',
  FILE_TOO_LARGE: 'Each attachment is too large.',
  GENERATION_FAILED: 'Generation failed.',
  IMAGE_FAILED: 'Image generation failed.',
  INPUT_TOO_LARGE: 'Generation input is too large.',
  LLM_FAILED: 'AI generation failed.',
  NO_INPUT: 'Add a prompt or upload a supported data file.',
  PARSE_FAILED: 'Could not read the generation input.',
  UNSUPPORTED_FILE_TYPE: 'Use CSV, TSV, XLSX, JSON, TXT, or Markdown attachments.',
};

export class GenerationError extends Error {
  readonly code: GenerationErrorCode;
  readonly status: number;

  constructor(code: GenerationErrorCode, message: string, status = 400) {
    super(message);
    this.name = 'GenerationError';
    this.code = code;
    this.status = status;
  }
}

export function isGenerationError(error: unknown): error is GenerationError {
  return error instanceof GenerationError;
}

export function safeGenerationFailureForCode(code: unknown): {
  code: GenerationErrorCode;
  message: string;
} {
  const safeCode =
    typeof code === 'string'
    && Object.prototype.hasOwnProperty.call(PUBLIC_GENERATION_ERROR_MESSAGES, code)
      ? (code as GenerationErrorCode)
      : 'GENERATION_FAILED';
  return {
    code: safeCode,
    message: PUBLIC_GENERATION_ERROR_MESSAGES[safeCode],
  };
}

export function toSafeGenerationFailure(error: unknown): {
  code: GenerationErrorCode;
  message: string;
} {
  return safeGenerationFailureForCode(isGenerationError(error) ? error.code : null);
}
