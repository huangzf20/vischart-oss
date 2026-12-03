/**
 * Shared validation, prompts, and schema for the canvas chart AI assistant.
 * Author: Mike
 */

import { z } from 'zod';
import { CHART_PATTERN_PRESET_IDS } from './chartPatterns';
import { CHART_KINDS } from './chartTypes';
import { settingsFieldsFor } from './chartSettings';

export const AI_CHART_ASSISTANT_MODEL = 'anthropic/claude-sonnet-5.5';
export const AI_CHART_ASSISTANT_MAX_PROMPT_CHARS = 5000;
export const AI_CHART_ASSISTANT_MAX_TOKENS = 8000;
/** Model is given one extra attempt when its first reply fails JSON/schema validation. */
export const AI_CHART_ASSISTANT_MAX_ATTEMPTS = 2;

const ChartTextStyleSchema = z.object({
  color: z.string().optional(),
  fontFamily: z.string().optional(),
  fontSize: z.number().optional(),
});

const ChartTitleStyleSchema = ChartTextStyleSchema.extend({
  fontWeight: z.union([z.literal(400), z.literal(600), z.literal(700), z.literal(800)]).optional(),
});

/** Mirrors ChartSettings (chartSettings.ts) — every field optional so partial patches validate. */
const ChartSettingsSchema = z.object({
  backgroundColor: z.string().optional(),
  barBorderRadius: z.number().optional(),
  barBottomRadius: z.number().optional(),
  barWidth: z.number().optional(),
  borderRadius: z.number().optional(),
  padAngle: z.number().optional(),
  startAngle: z.number().optional(),
  gaugeLineWidth: z.number().optional(),
  showGaugeTicks: z.boolean().optional(),
  showCategoryName: z.boolean().optional(),
  mapAreaColor: z.string().optional(),
  mapBorderColor: z.string().optional(),
  mapLineColor: z.string().optional(),
  visualMapMinColor: z.string().optional(),
  visualMapMaxColor: z.string().optional(),
  divergingLeftColor: z.string().optional(),
  divergingRightColor: z.string().optional(),
  divergingLeftPattern: z.enum(CHART_PATTERN_PRESET_IDS).nullable().optional(),
  divergingRightPattern: z.enum(CHART_PATTERN_PRESET_IDS).nullable().optional(),
  candlestickRisingColor: z.string().optional(),
  candlestickFallingColor: z.string().optional(),
  waterfallTotalPosition: z.enum(['left', 'right']).optional(),
  lineDashed: z.boolean().optional(),
  lineSeriesIndexes: z.array(z.number()).optional(),
  lineWidth: z.number().optional(),
  symbolSize: z.number().optional(),
  patternScale: z.number().optional(),
  showAxisLine: z.boolean().optional(),
  showGridLines: z.boolean().optional(),
  gridLineColor: z.string().optional(),
  gridLineWidth: z.number().optional(),
  showLegend: z.boolean().optional(),
  legendAlign: z.enum(['left', 'center', 'right']).optional(),
  legendVerticalAlign: z.enum(['top', 'bottom']).optional(),
  legendStyle: ChartTextStyleSchema.optional(),
  showLinePoints: z.boolean().optional(),
  showLineEndArrow: z.boolean().optional(),
  showTitle: z.boolean().optional(),
  titleAlign: z.enum(['left', 'center', 'right']).optional(),
  titleStyle: ChartTitleStyleSchema.optional(),
  showValueLabels: z.boolean().optional(),
  valueLabelPrefix: z.string().optional(),
  valueLabelUnit: z.string().optional(),
  showVisualMap: z.boolean().optional(),
  showXAxis: z.boolean().optional(),
  showYAxis: z.boolean().optional(),
  smooth: z.boolean().optional(),
  stacked: z.boolean().optional(),
  treeNodeSize: z.number().optional(),
  treeNodeColor: z.string().optional(),
  treeLineColor: z.string().optional(),
  sunburstLabelRotate: z.enum(['radial', 'tangential', 'none']).optional(),
  sunburstSolid: z.boolean().optional(),
  sunburstBorderRadius: z.number().optional(),
  sunburstBorderWidth: z.number().optional(),
  sunburstBorderColor: z.string().optional(),
  sunburstColorMode: z.enum(['level', 'group']).optional(),
  sunburstLevelColors: z.array(z.union([z.string(), z.null()])).optional(),
  sunburstGroupColors: z.record(z.string()).optional(),
  valueLabelStyle: ChartTextStyleSchema.optional(),
  visualMapOrient: z.enum(['horizontal', 'vertical']).optional(),
  xAxisLabelStyle: ChartTextStyleSchema.optional(),
  yAxisLabelStyle: ChartTextStyleSchema.optional(),
});

const ChartSeriesSchema = z.object({
  name: z.string(),
  data: z.array(z.number()),
  color: z.string().optional(),
  pattern: z.enum(CHART_PATTERN_PRESET_IDS).nullable().optional(),
  pointColors: z.array(z.union([z.string(), z.null()])).optional(),
  markPoints: z.array(z.boolean()).optional(),
});

const ChartDataSchema = z.object({
  xAxis: z.array(z.string()),
  series: z.array(ChartSeriesSchema),
  rowColors: z.array(z.union([z.string(), z.null()])).optional(),
  rowPatterns: z.array(z.union([z.enum(CHART_PATTERN_PRESET_IDS), z.null()])).optional(),
  edgeTargets: z.array(z.string()).optional(),
});

/**
 * Full chart state shape shared by the request (current chart, sent as system-prompt
 * context) and the response (model's proposed update) — both sides use the same schema.
 */
export const AiChartAssistantChartStateSchema = z.object({
  chartType: z.enum(CHART_KINDS),
  title: z.string().max(200),
  seriesLabel: z.string().max(200),
  palette: z.array(z.string()).min(1),
  data: ChartDataSchema,
  chartSettings: ChartSettingsSchema.optional(),
});

export type AiChartAssistantChartState = z.infer<typeof AiChartAssistantChartStateSchema>;
export type AiChartAssistantResult = AiChartAssistantChartState;

export type AiChartAssistantInput = AiChartAssistantChartState & {
  prompt: string;
};

export type ParseAiChartAssistantBodyResult =
  | { ok: true; value: AiChartAssistantInput }
  | { ok: false; code: string; message: string; status: number };

export function parseAiChartAssistantBody(body: unknown): ParseAiChartAssistantBodyResult {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const promptRaw = typeof record?.prompt === 'string' ? record.prompt : '';
  const prompt = promptRaw.trim();

  if (!prompt) {
    return {
      ok: false,
      code: 'INVALID_PROMPT',
      message: 'Prompt is required.',
      status: 400,
    };
  }

  if (prompt.length > AI_CHART_ASSISTANT_MAX_PROMPT_CHARS) {
    return {
      ok: false,
      code: 'PROMPT_TOO_LONG',
      message: `Prompt must be ${AI_CHART_ASSISTANT_MAX_PROMPT_CHARS} characters or fewer.`,
      status: 400,
    };
  }

  const chartParsed = AiChartAssistantChartStateSchema.safeParse(record?.chart);
  if (!chartParsed.success) {
    return {
      ok: false,
      code: 'INVALID_CHART',
      message: 'Chart content is missing or malformed.',
      status: 400,
    };
  }

  return {
    ok: true,
    value: { prompt, ...chartParsed.data },
  };
}

/**
 * The current chart (data + settings + available configurable fields) becomes the
 * system prompt so the model edits in place instead of inventing an unrelated chart.
 */
export function buildAiChartAssistantSystemPrompt(chart: AiChartAssistantChartState): string {
  const fieldsDescription = settingsFieldsFor(chart.chartType)
    .map((field) => `- ${field.key} (${field.control})`)
    .join('\n');

  return [
    'You are a chart editing assistant embedded in a data-visualization canvas editor.',
    'You are given the full current state of one chart plus a user instruction, and must return the updated chart state as a single JSON object.',
    'CRITICAL: your raw output is parsed directly and re-rendered as the chart. Output ONLY the JSON object — no markdown code fences, no prose, no explanation, nothing before or after the JSON. Any non-JSON content will break rendering.',
    'The JSON object must have exactly these top-level keys: chartType, title, seriesLabel, palette, data, chartSettings.',
    `chartType must be exactly one of: ${CHART_KINDS.join(', ')}.`,
    'palette is an array of hex color strings (#rgb or #rrggbb) for the chart series/segments.',
    `data.xAxis is an array of category label strings. data.series is an array of { name, data, color?, pattern?, pointColors?, markPoints? } where data is a number array the same length as xAxis. data.rowPatterns is an optional category-aligned array. Valid pattern values are ${CHART_PATTERN_PRESET_IDS.join(', ')} or null. Keep xAxis/series length and order unless the instruction explicitly asks to add, remove, or reorder categories or series.`,
    'chartSettings should only include the keys you intentionally change; omit any key you leave untouched, it will be merged onto the existing settings.',
    'Only change what the instruction asks for — copy every other field through unchanged from the current chart state below. Never invent data the user did not ask for; if the instruction is ambiguous, make the smallest reasonable change.',
    '',
    'Current chart state (JSON):',
    JSON.stringify(chart),
    '',
    `Configurable settings available for chart type "${chart.chartType}" (key (control type)):`,
    fieldsDescription || '(none)',
  ].join('\n');
}

export function buildAiChartAssistantUserPrompt(prompt: string): string {
  return prompt;
}

/**
 * Merge the model's result onto the current chart: `chartSettings` is a partial
 * patch (per the system prompt contract above) so untouched keys must survive.
 */
export function mergeAiChartAssistantResult(
  current: { chartSettings?: AiChartAssistantChartState['chartSettings'] },
  result: AiChartAssistantResult,
): AiChartAssistantResult {
  return {
    ...result,
    chartSettings: result.chartSettings
      ? { ...current.chartSettings, ...result.chartSettings }
      : current.chartSettings,
  };
}

/**
 * Second (and final) attempt prompt when the model's first reply failed JSON/schema
 * validation — restates the instruction plus what went wrong.
 */
export function buildAiChartAssistantRetryPrompt(
  originalPrompt: string,
  invalidOutput: string,
  errorMessage: string,
): string {
  return [
    originalPrompt,
    '',
    '---',
    'Your previous response could not be parsed as valid JSON matching the required schema.',
    `Validation error: ${errorMessage}`,
    `Previous output (may be truncated): ${invalidOutput.slice(0, 2000)}`,
    'Return ONLY a corrected, complete JSON object with exactly the top-level keys chartType, title, seriesLabel, palette, data, chartSettings. No markdown, no explanations, nothing else.',
  ].join('\n');
}
