import { describe, expect, it } from 'vitest';
import { assertGenerateInputCharLimit } from './assertGenerateInputCharLimit';
import { MAX_GENERATE_INPUT_CHARS } from './constants';
import { GenerationError } from './errors';
import type { GenerateInput } from './types';

function makeInput(overrides: Partial<GenerateInput> = {}): GenerateInput {
  return {
    aspectRatio: 'auto',
    files: [],
    languageId: 'en',
    languageLabel: 'English',
    pageCount: 1,
    prompt: '',
    ...overrides,
  };
}

describe('assertGenerateInputCharLimit', () => {
  it('allows prompt and extracted file content within the limit', () => {
    expect(() =>
      assertGenerateInputCharLimit(
        makeInput({
          prompt: 'Build a poster from this data',
          files: [{ buffer: Buffer.from('name,value\nA,1'), name: 'data.csv' }],
        }),
      ),
    ).not.toThrow();
  });

  it('allows input at exactly the character limit', () => {
    expect(() =>
      assertGenerateInputCharLimit(makeInput({ prompt: 'z'.repeat(MAX_GENERATE_INPUT_CHARS) })),
    ).not.toThrow();
  });

  it('rejects when prompt plus file content exceeds 500_000 characters', () => {
    const prompt = 'x'.repeat(100_000);
    const fileContent = 'y'.repeat(MAX_GENERATE_INPUT_CHARS - prompt.length + 1);

    expect(() =>
      assertGenerateInputCharLimit(
        makeInput({
          prompt,
          files: [{ buffer: Buffer.from(fileContent), name: 'notes.txt' }],
        }),
      ),
    ).toThrow(GenerationError);

    try {
      assertGenerateInputCharLimit(
        makeInput({
          prompt,
          files: [{ buffer: Buffer.from(fileContent), name: 'notes.txt' }],
        }),
      );
    } catch (error) {
      expect(error).toBeInstanceOf(GenerationError);
      expect(error).toMatchObject({
        code: 'INPUT_TOO_LARGE',
        status: 400,
        message:
          'Input is too large. Please remove unrelated content and keep only the important data.',
      });
    }
  });
});
