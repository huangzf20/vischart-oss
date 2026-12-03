import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { generateObject, hasGatewayCredentials } = vi.hoisted(() => ({
  generateObject: vi.fn(),
  hasGatewayCredentials: vi.fn(() => true),
}));

vi.mock('ai', async () => {
  const actual = await vi.importActual<typeof import('ai')>('ai');
  return { ...actual, generateObject };
});

vi.mock('./gateway', async () => {
  const actual = await vi.importActual<typeof import('./gateway')>('./gateway');
  return {
    ...actual,
    hasGatewayCredentials,
    logAiCallInput: vi.fn(),
    logAiCallOutput: vi.fn(),
  };
});

const { NoObjectGeneratedError } = await import('ai');
const { createCreationPlan } = await import('./creationPlan');

const profile = { hasRealData: false, datasets: [], textArtifacts: [] };
const input = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 1 as const,
  prompt: 'Show NPS',
};

const plan = {
  projectName: 'Loyalty',
  projectType: 'poster',
  pages: [
    {
      page: 1,
      prompt: 'loyalty',
      description: 'NPS is 72.',
      data: [{ name: 'NPS', value: 72 }],
    },
  ],
};

function schemaError(issueMessage: string): Error {
  const error = new NoObjectGeneratedError({
    message: 'response did not match schema',
    text: '{}',
    response: { id: '1', timestamp: new Date(), modelId: 'm' },
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } as never,
    finishReason: 'stop',
  });
  Object.assign(error, { cause: { issues: [{ path: ['pages', 0, 'data'], message: issueMessage }] } });
  return error;
}

describe('createCreationPlan', () => {
  beforeEach(() => {
    vi.stubEnv('GENERATION_MODEL', undefined);
    generateObject.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('retries once with concrete schema issues then succeeds', async () => {
    generateObject
      .mockRejectedValueOnce(schemaError('Expected array, received number'))
      .mockResolvedValueOnce({ object: plan });

    const result = await createCreationPlan(profile, input);

    expect(result.pages).toHaveLength(1);
    expect(generateObject).toHaveBeenCalledTimes(2);
    for (const [call] of generateObject.mock.calls) {
      expect(call.model).toBe('anthropic/claude-sonnet-5.5');
    }

    const firstCall = generateObject.mock.calls[0]?.[0];
    expect(firstCall.maxRetries).toBe(0);
    expect(firstCall.prompt).not.toContain('Expected array');

    const retryPrompt = generateObject.mock.calls[1]?.[0].prompt as string;
    expect(retryPrompt).toContain('Expected array, received number');
    expect(retryPrompt).toContain('number[][]');
  });

  it('does not retry when the failure is not a schema miss', async () => {
    generateObject.mockRejectedValue(new Error('fetch failed'));

    await expect(createCreationPlan(profile, input)).rejects.toThrow('fetch failed');
    expect(generateObject).toHaveBeenCalledTimes(1);
  });
});
