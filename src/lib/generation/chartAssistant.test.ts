import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartData } from '../canvasModel';

const generateObject = vi.fn();
const hasGatewayCredentials = vi.fn();
const logAiCallInput = vi.fn();
const logAiCallOutput = vi.fn();
const formatGatewayError = vi.fn((error: unknown) =>
  error instanceof Error ? error.message : String(error),
);

class FakeNoObjectGeneratedError extends Error {
  readonly text?: string;

  constructor(message: string, text?: string) {
    super(message);
    this.name = 'NoObjectGeneratedError';
    this.text = text;
  }

  static isInstance(error: unknown): error is FakeNoObjectGeneratedError {
    return error instanceof FakeNoObjectGeneratedError;
  }
}

vi.mock('ai', () => ({
  generateObject: (...args: unknown[]) => generateObject(...args),
  NoObjectGeneratedError: FakeNoObjectGeneratedError,
}));

vi.mock('./gateway', () => ({
  formatGatewayError: (error: unknown) => formatGatewayError(error),
  hasGatewayCredentials: () => hasGatewayCredentials(),
  logAiCallInput: (...args: unknown[]) => logAiCallInput(...args),
  logAiCallOutput: (...args: unknown[]) => logAiCallOutput(...args),
  OPENAI_OBJECT_PROVIDER_OPTIONS: { openai: { strictJsonSchema: false } },
}));

const sampleData: ChartData = {
  xAxis: ['Jan', 'Feb', 'Mar'],
  series: [{ name: 'Revenue', data: [10, 20, 30] }],
};

const baseChart = {
  chartType: 'bar' as const,
  title: 'Monthly Revenue',
  seriesLabel: 'Revenue',
  palette: ['#4285f4'],
  data: sampleData,
  chartSettings: { showTitle: true },
};

describe('generateChartAssistantPatch', () => {
  beforeEach(() => {
    vi.resetModules();
    generateObject.mockReset();
    hasGatewayCredentials.mockReset();
    logAiCallInput.mockReset();
    logAiCallOutput.mockReset();
    hasGatewayCredentials.mockReturnValue(true);
    delete process.env.GENERATION_MODEL;
  });

  it('calls generateObject once and returns the chart patch on success', async () => {
    generateObject.mockResolvedValue({
      object: { ...baseChart, chartType: 'line', title: 'Monthly Revenue (line)' },
    });

    const { generateChartAssistantPatch } = await import('./chartAssistant');
    const { AI_CHART_ASSISTANT_MODEL, AiChartAssistantChartStateSchema } = await import(
      '../aiChartAssistant'
    );

    const result = await generateChartAssistantPatch({
      prompt: 'Switch to a line chart',
      ...baseChart,
    });

    expect(generateObject).toHaveBeenCalledTimes(1);
    expect(generateObject).toHaveBeenCalledWith(
      expect.objectContaining({
        model: AI_CHART_ASSISTANT_MODEL,
        schema: AiChartAssistantChartStateSchema,
        system: expect.stringContaining('Monthly Revenue'),
        prompt: 'Switch to a line chart',
      }),
    );
    expect(result.chartType).toBe('line');
  });

  it('retries once with the validation error when the first reply is invalid JSON, then succeeds', async () => {
    generateObject
      .mockRejectedValueOnce(
        new FakeNoObjectGeneratedError('could not parse response', 'not valid json'),
      )
      .mockResolvedValueOnce({ object: { ...baseChart, title: 'Fixed on retry' } });

    const { generateChartAssistantPatch } = await import('./chartAssistant');

    const result = await generateChartAssistantPatch({
      prompt: 'Rename the title',
      ...baseChart,
    });

    expect(generateObject).toHaveBeenCalledTimes(2);
    const retryCallArgs = generateObject.mock.calls[1]?.[0] as { prompt: string };
    expect(retryCallArgs.prompt).toContain('Rename the title');
    expect(retryCallArgs.prompt).toContain('not valid json');
    expect(retryCallArgs.prompt).toContain('could not parse response');
    expect(result.title).toBe('Fixed on retry');
  });

  it('gives up after exactly one retry and throws a friendly error', async () => {
    generateObject
      .mockRejectedValueOnce(new FakeNoObjectGeneratedError('bad json #1', 'oops'))
      .mockRejectedValueOnce(new FakeNoObjectGeneratedError('bad json #2', 'oops again'));

    const { generateChartAssistantPatch } = await import('./chartAssistant');

    await expect(
      generateChartAssistantPatch({ prompt: 'Rename the title', ...baseChart }),
    ).rejects.toMatchObject({
      code: 'LLM_FAILED',
      status: 502,
      message: 'AI returned invalid chart JSON twice.',
    });
    expect(generateObject).toHaveBeenCalledTimes(2);
  });

  it('does not retry on unrelated (non-validation) failures', async () => {
    generateObject.mockRejectedValueOnce(new Error('network down'));

    const { generateChartAssistantPatch } = await import('./chartAssistant');

    await expect(
      generateChartAssistantPatch({ prompt: 'Rename the title', ...baseChart }),
    ).rejects.toMatchObject({ code: 'LLM_FAILED', status: 502 });
    expect(generateObject).toHaveBeenCalledTimes(1);
  });

  it('throws when gateway credentials are missing', async () => {
    hasGatewayCredentials.mockReturnValue(false);

    const { generateChartAssistantPatch } = await import('./chartAssistant');
    await expect(
      generateChartAssistantPatch({ prompt: 'Rename the title', ...baseChart }),
    ).rejects.toMatchObject({ code: 'LLM_FAILED', status: 503 });
    expect(generateObject).not.toHaveBeenCalled();
  });
});
