import { describe, expect, it } from 'vitest';
import * as errors from './errors';

describe('safe async generation failures', () => {
  it('maps provider details to stable public messages by code', () => {
    expect(typeof errors.toSafeGenerationFailure).toBe('function');
    if (typeof errors.toSafeGenerationFailure !== 'function') return;

    expect(
      errors.toSafeGenerationFailure(
        new errors.GenerationError(
          'LLM_FAILED',
          'Gateway private model returned secret provider payload',
          502,
        ),
      ),
    ).toEqual({ code: 'LLM_FAILED', message: 'AI generation failed.' });
    expect(
      errors.toSafeGenerationFailure(new Error('storage bucket and database connection leaked')),
    ).toEqual({ code: 'GENERATION_FAILED', message: 'Generation failed.' });
  });

  it('keeps known input failures friendly without echoing their original detail', () => {
    expect(typeof errors.toSafeGenerationFailure).toBe('function');
    if (typeof errors.toSafeGenerationFailure !== 'function') return;

    expect(
      errors.toSafeGenerationFailure(
        new errors.GenerationError('NO_INPUT', 'internal path /private/input.csv', 400),
      ),
    ).toEqual({
      code: 'NO_INPUT',
      message: 'Add a prompt or upload a supported data file.',
    });
    expect(
      errors.toSafeGenerationFailure(
        new errors.GenerationError('UNSUPPORTED_FILE_TYPE', 'secret.exe parser failed', 400),
      ),
    ).toEqual({
      code: 'UNSUPPORTED_FILE_TYPE',
      message: 'Use CSV, TSV, XLSX, JSON, TXT, or Markdown attachments.',
    });
  });
});
