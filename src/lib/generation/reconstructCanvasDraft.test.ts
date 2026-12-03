import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { generateObject, downloadGenerationBytes, hasGatewayCredentials, NoObjectGeneratedError } =
  vi.hoisted(() => {
    const generateObject = vi.fn();
    const downloadGenerationBytes = vi.fn();
    const hasGatewayCredentials = vi.fn(() => true);
    return { generateObject, downloadGenerationBytes, hasGatewayCredentials, NoObjectGeneratedError: null as unknown };
  });

vi.mock('ai', async () => {
  const actual = await vi.importActual<typeof import('ai')>('ai');
  return { ...actual, generateObject };
});

vi.mock('./generationArtifacts', () => ({
  downloadGenerationBytes,
}));

vi.mock('./gateway', async () => {
  const actual = await vi.importActual<typeof import('./gateway')>('./gateway');
  return {
    ...actual,
    hasGatewayCredentials,
    logAiCallInput: vi.fn(),
    logAiCallOutput: vi.fn(),
  };
});

vi.mock('./longRunningGateway', () => ({
  longRunningGateway: (model: string) => model,
  OPENAI_GATEWAY_ROUTING: { only: ['openai'], order: ['openai'] },
}));

const { NoObjectGeneratedError: RealNoObjectGeneratedError } = await import('ai');
const { reconstructCanvasDraft } = await import('./reconstructCanvasDraft');

const artboard = { width: 794, height: 1123 };
const page = {
  page: 1,
  data: [{ name: 'NPS', value: 72 }],
  prompt: 'loyalty',
  headline: 'Loyalty 72',
  description: 'NPS is 72',
};
const input = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 1 as const,
  prompt: 'Show NPS',
};

describe('reconstructCanvasDraft', () => {
  beforeEach(() => {
    vi.stubEnv('GENERATION_MODEL', undefined);
    generateObject.mockReset();
    downloadGenerationBytes.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
    downloadGenerationBytes.mockResolvedValue({
      bytes: Buffer.from('fake-png'),
      contentType: 'image/png',
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    { override: undefined, model: 'anthropic/claude-sonnet-5.5', openai: false },
    { override: 'anthropic/claude-sonnet-5', model: 'anthropic/claude-sonnet-5', openai: false },
    { override: 'openai/gpt-4.1', model: 'openai/gpt-4.1', openai: true },
  ])('routes $model without an incompatible provider restriction', async ({ override, model, openai }) => {
    vi.stubEnv('GENERATION_MODEL', override);
    generateObject.mockResolvedValue({ object: { elements: [], assets: [] } });

    await reconstructCanvasDraft({
      artboard,
      blueprintPath: 'user/job/blueprints/page-1.png',
      input,
      page,
    });

    const call = generateObject.mock.calls[0]?.[0];
    expect(call.model).toBe(model);
    if (openai) {
      expect(call.providerOptions).toEqual({
        openai: { strictJsonSchema: false },
        gateway: { only: ['openai'], order: ['openai'] },
      });
    } else {
      expect(call.providerOptions).toBeUndefined();
    }
  });

  it('sends the blueprint as an image part with CreationPlan text', async () => {
    generateObject.mockResolvedValue({
      object: {
        background: { fill: { kind: 'color', value: '#fff' } },
        elements: [
          {
            id: 'title',
            type: 'text',
            x: 40,
            y: 40,
            width: 400,
            height: 60,
            content: 'Loyalty 72',
            color: '#111',
            fontSize: 40,
            fontWeight: 700,
            align: 'left',
          },
        ],
        assets: [],
      },
    });

    const draft = await reconstructCanvasDraft({
      artboard,
      blueprintPath: 'user/job/blueprints/page-1.png',
      input,
      page,
    });

    expect(draft.elements[0]).toMatchObject({ content: 'Loyalty 72' });
    const call = generateObject.mock.calls[0]?.[0];
    expect(call.maxRetries).toBe(0);
    const content = call.messages[0].content;
    expect(content.some((part: { type: string }) => part.type === 'image')).toBe(true);
    expect(content[0].text).toContain('Loyalty 72');
    expect(content[0].text).toContain('794');
  });

  it('retries once with concrete schema issues then succeeds', async () => {
    const schemaError = new RealNoObjectGeneratedError({
      message: 'response did not match schema',
      text: '{}',
      response: { id: '1', timestamp: new Date(), modelId: 'm' },
      usage: {
        inputTokens: 1,
        outputTokens: 1,
        totalTokens: 2,
      } as never,
      finishReason: 'stop',
    });
    Object.assign(schemaError, {
      cause: {
        issues: [{ path: ['elements', 0], message: 'Element title outside artboard' }],
      },
    });

    generateObject
      .mockRejectedValueOnce(schemaError)
      .mockResolvedValueOnce({
        object: {
          background: { fill: { kind: 'color', value: '#fff' } },
          elements: [
            {
              id: 'title',
              type: 'text',
              x: 40,
              y: 40,
              width: 400,
              height: 60,
              content: 'Loyalty 72',
              color: '#111',
              fontSize: 40,
              fontWeight: 700,
              align: 'left',
            },
          ],
          assets: [],
        },
      });

    const draft = await reconstructCanvasDraft({
      artboard,
      blueprintPath: 'user/job/blueprints/page-1.png',
      input,
      page,
    });

    expect(draft.elements).toHaveLength(1);
    expect(generateObject).toHaveBeenCalledTimes(2);
    const retryPrompt = generateObject.mock.calls[1]?.[0].messages[0].content[0].text as string;
    expect(retryPrompt).toContain('outside artboard');
  });
});
