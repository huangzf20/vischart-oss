import { NoObjectGeneratedError, TypeValidationError } from 'ai';
import { describe, expect, it, vi } from 'vitest';
import {
  composeRepairText,
  describeObjectGenerationFailure,
  logAiCallInput,
  logAiCallOutput,
  repairStringifiedSubtrees,
} from './gateway';

/**
 * Mirrors what `generateObject` hands `repairText`: a TypeValidationError whose
 * cause carries the Zod issues.
 */
function validationError(issues: { path: (string | number)[]; message: string }[]): Error {
  return new TypeValidationError({
    value: {},
    cause: Object.assign(new Error('schema rejected'), { issues }),
  });
}

describe('repairStringifiedSubtrees', () => {
  it('parses a subtree the model serialized into a string', async () => {
    const text = JSON.stringify({
      name: 'Bold report',
      slide: JSON.stringify({ elements: [{ id: 'title', type: 'text' }] }),
    });

    const repaired = await repairStringifiedSubtrees({
      text,
      error: validationError([{ path: ['slide'], message: 'Expected object, received string' }]),
    });

    expect(repaired).not.toBeNull();
    expect(JSON.parse(repaired!)).toEqual({
      name: 'Bold report',
      slide: { elements: [{ id: 'title', type: 'text' }] },
    });
  });

  it('leaves free-text fields alone even when they look like JSON', async () => {
    const text = JSON.stringify({
      slide: { elements: [{ id: 'code', type: 'text', content: '{"looks": "like json"}' }] },
    });

    const repaired = await repairStringifiedSubtrees({
      text,
      error: validationError([{ path: ['slide'], message: 'invalid' }]),
    });

    expect(repaired).toBeNull();
  });

  it('gives up when the serialized subtree is itself malformed', async () => {
    // What a model that hand-escapes 12KB actually produces: a dropped quote.
    const text = '{"slide":"{\\"elements\\":[{\\"id\\":\\"title\\",type\\":\\"text\\"}]}"}';

    const repaired = await repairStringifiedSubtrees({
      text,
      error: validationError([{ path: ['slide'], message: 'Expected object, received string' }]),
    });

    expect(repaired).toBeNull();
  });

  it('ignores errors that are not schema validation failures', async () => {
    const repaired = await repairStringifiedSubtrees({
      text: JSON.stringify({ slide: '{"elements":[]}' }),
      error: new Error('gateway exploded'),
    });

    expect(repaired).toBeNull();
  });
});

describe('composeRepairText', () => {
  it('feeds each repair the previous result and reports the last one', async () => {
    const first = vi.fn(async () => '{"step":1}');
    const second = vi.fn(async ({ text }: { text: string }) => `${text.slice(0, -1)},"step2":true}`);

    const repaired = await composeRepairText(first, second)({
      text: '{}',
      error: new Error('boom'),
    });

    expect(second).toHaveBeenCalledWith({ text: '{"step":1}', error: expect.any(Error) });
    expect(repaired).toBe('{"step":1,"step2":true}');
  });

  it('returns null when no repair applied', async () => {
    const repaired = await composeRepairText(
      async () => null,
      async () => null,
    )({ text: '{}', error: new Error('boom') });

    expect(repaired).toBeNull();
  });
});

describe('describeObjectGenerationFailure', () => {
  it('leads with why the value was rejected instead of the value itself', () => {
    const rejected = JSON.stringify({ slide: 'x'.repeat(20_000) });
    const error = new NoObjectGeneratedError({
      message: `No object generated: response did not match schema.\nValue: ${rejected}`,
      cause: validationError([
        { path: ['slide'], message: 'Expected object, received string' },
        { path: ['bindings', 'text', 0, 'maxChars'], message: 'Required' },
      ]),
      text: rejected,
      response: { id: 'res-1', timestamp: new Date(0), modelId: 'anthropic/claude-sonnet-5.5' },
      usage: {
        inputTokens: 4200,
        outputTokens: 7800,
        totalTokens: 12_000,
        inputTokenDetails: {
          noCacheTokens: 4200,
          cacheReadTokens: undefined,
          cacheWriteTokens: undefined,
        },
        outputTokenDetails: { textTokens: 7800, reasoningTokens: undefined },
      },
      finishReason: 'stop',
    });

    const described = describeObjectGenerationFailure(error);

    expect(described).toContain('finishReason=stop');
    expect(described).toContain('outputTokens=7800');
    expect(described).toContain('slide: Expected object, received string');
    expect(described).toContain('bindings.text.0.maxChars: Required');
    // The whole rejected value would bury all of the above.
    expect(described.length).toBeLessThan(2000);
  });

  it('falls back to the generic formatter for non-object failures', () => {
    const described = describeObjectGenerationFailure(new Error('gateway exploded'));

    expect(described).toContain('gateway exploded');
  });
});

describe('production AI logging', () => {
  it('keeps operational metadata but omits prompts, source data, and model output', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    logAiCallInput('[test]', 'creation plan', {
      model: 'anthropic/claude-sonnet-5.5',
      prompt: 'private customer revenue',
      system: 'private system prompt',
    });
    logAiCallOutput('[test]', 'creation plan', {
      finishReason: 'stop',
      object: { customer: 'private customer revenue' },
      usage: { inputTokens: 12, outputTokens: 34, totalTokens: 46 },
    });

    const logs = JSON.stringify(info.mock.calls);
    expect(logs).toContain('anthropic/claude-sonnet-5.5');
    expect(logs).toContain('inputTokens');
    expect(logs).not.toContain('private customer revenue');
    expect(logs).not.toContain('private system prompt');

    info.mockRestore();
    vi.unstubAllEnvs();
  });
});
