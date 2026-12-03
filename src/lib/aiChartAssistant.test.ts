import { describe, expect, it } from 'vitest';
import type { ChartData } from './canvasModel';
import {
  AI_CHART_ASSISTANT_MAX_PROMPT_CHARS,
  AI_CHART_ASSISTANT_MODEL,
  AiChartAssistantChartStateSchema,
  buildAiChartAssistantRetryPrompt,
  buildAiChartAssistantSystemPrompt,
  buildAiChartAssistantUserPrompt,
  mergeAiChartAssistantResult,
  parseAiChartAssistantBody,
} from './aiChartAssistant';

const sampleData: ChartData = {
  xAxis: ['Jan', 'Feb', 'Mar'],
  series: [{ name: 'Revenue', data: [10, 20, 30] }],
};

const sampleChart = {
  chartType: 'bar' as const,
  title: 'Monthly Revenue',
  seriesLabel: 'Revenue',
  palette: ['#4285f4', '#34a853'],
  data: sampleData,
  chartSettings: { showTitle: true, showLegend: false },
};

describe('aiChartAssistant constants', () => {
  it('caps the user prompt at 5000 chars and uses Claude Sonnet 5.5', () => {
    expect(AI_CHART_ASSISTANT_MAX_PROMPT_CHARS).toBe(5000);
    expect(AI_CHART_ASSISTANT_MODEL).toBe('anthropic/claude-sonnet-5.5');
  });
});

describe('parseAiChartAssistantBody', () => {
  it('accepts a trimmed prompt and a well-formed chart', () => {
    const result = parseAiChartAssistantBody({
      prompt: '  make the bars green  ',
      chart: sampleChart,
    });
    expect(result).toEqual({
      ok: true,
      value: { prompt: 'make the bars green', ...sampleChart },
    });
  });

  it('rejects an empty prompt', () => {
    expect(parseAiChartAssistantBody({ prompt: '   ', chart: sampleChart })).toEqual({
      ok: false,
      code: 'INVALID_PROMPT',
      message: 'Prompt is required.',
      status: 400,
    });
  });

  it('rejects a prompt longer than 5000 characters', () => {
    const prompt = 'a'.repeat(AI_CHART_ASSISTANT_MAX_PROMPT_CHARS + 1);
    expect(parseAiChartAssistantBody({ prompt, chart: sampleChart })).toEqual({
      ok: false,
      code: 'PROMPT_TOO_LONG',
      message: `Prompt must be ${AI_CHART_ASSISTANT_MAX_PROMPT_CHARS} characters or fewer.`,
      status: 400,
    });
  });

  it('rejects a missing or malformed chart', () => {
    expect(
      parseAiChartAssistantBody({ prompt: 'switch to line chart', chart: { title: 'x' } }),
    ).toEqual({
      ok: false,
      code: 'INVALID_CHART',
      message: 'Chart content is missing or malformed.',
      status: 400,
    });
  });

  it('rejects an unknown chartType', () => {
    expect(
      parseAiChartAssistantBody({
        prompt: 'switch to line chart',
        chart: { ...sampleChart, chartType: 'not-a-real-kind' },
      }).ok,
    ).toBe(false);
  });
});

describe('AiChartAssistantChartStateSchema', () => {
  it('strips unknown chartSettings keys instead of failing', () => {
    const parsed = AiChartAssistantChartStateSchema.parse({
      ...sampleChart,
      chartSettings: { ...sampleChart.chartSettings, madeUpField: 'nope' },
    });
    expect(parsed.chartSettings).not.toHaveProperty('madeUpField');
    expect(parsed.chartSettings?.showTitle).toBe(true);
  });

  it('allows chartSettings to be omitted entirely', () => {
    const { chartSettings, ...rest } = sampleChart;
    expect(() => AiChartAssistantChartStateSchema.parse(rest)).not.toThrow();
    void chartSettings;
  });

  it('preserves valid series and row pattern presets', () => {
    const parsed = AiChartAssistantChartStateSchema.parse({
      ...sampleChart,
      data: {
        ...sampleData,
        series: [{ ...sampleData.series[0], pattern: 'dots' }],
        rowPatterns: ['waves', null, 'diagonal'],
      },
    });

    expect(parsed.data.series[0]?.pattern).toBe('dots');
    expect(parsed.data.rowPatterns).toEqual(['waves', null, 'diagonal']);
  });
});

describe('aiChartAssistant prompts', () => {
  it('embeds the full chart state and forbids non-JSON output in the system prompt', () => {
    const system = buildAiChartAssistantSystemPrompt(sampleChart);
    expect(system).toMatch(/only the json object/i);
    expect(system).toContain('Monthly Revenue');
    expect(system).toContain('"chartType":"bar"');
    expect(system).toMatch(/showTitle/);
    expect(system).toContain('chartType, title, seriesLabel, palette, data, chartSettings');
    expect(system).toContain('rowPatterns');
    expect(system).toContain('pattern?');
  });

  it('passes the raw user instruction through as the prompt', () => {
    expect(buildAiChartAssistantUserPrompt('Switch to a line chart')).toBe(
      'Switch to a line chart',
    );
  });

  it('restates the instruction and the validation error on retry', () => {
    const retry = buildAiChartAssistantRetryPrompt(
      'Switch to a line chart',
      'not json at all',
      'Expected object, received string',
    );
    expect(retry).toContain('Switch to a line chart');
    expect(retry).toContain('Expected object, received string');
    expect(retry).toContain('not json at all');
    expect(retry).toMatch(/only.*corrected.*json/i);
  });
});

describe('mergeAiChartAssistantResult', () => {
  it('merges a partial chartSettings patch onto the existing settings', () => {
    const merged = mergeAiChartAssistantResult(
      { chartSettings: { showTitle: true, showLegend: false, barWidth: 18 } },
      { ...sampleChart, chartSettings: { showLegend: true } },
    );
    expect(merged.chartSettings).toEqual({
      showTitle: true,
      showLegend: true,
      barWidth: 18,
    });
  });

  it('keeps the existing settings untouched when the model omits chartSettings', () => {
    const { chartSettings, ...resultWithoutSettings } = sampleChart;
    void chartSettings;
    const merged = mergeAiChartAssistantResult(
      { chartSettings: { showTitle: false } },
      resultWithoutSettings,
    );
    expect(merged.chartSettings).toEqual({ showTitle: false });
  });
});
