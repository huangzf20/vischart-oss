import { MAX_GENERATE_INPUT_CHARS } from './constants';
import { GenerationError } from './errors';
import type { GenerateInput } from './types';

/**
 * Reject compose generate when prompt + uploaded document text is too large.
 * Author: Mike
 */
export function countGenerateInputChars(input: GenerateInput): number {
  const fileChars = input.files.reduce(
    (sum, file) => sum + file.buffer.toString('utf8').length,
    0,
  );
  return input.prompt.length + fileChars;
}

export function assertGenerateInputCharLimit(input: GenerateInput): void {
  if (countGenerateInputChars(input) <= MAX_GENERATE_INPUT_CHARS) {
    return;
  }

  throw new GenerationError(
    'INPUT_TOO_LARGE',
    'Input is too large. Please remove unrelated content and keep only the important data.',
    400,
  );
}
