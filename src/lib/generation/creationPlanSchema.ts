import { z } from 'zod';
import { PROJECT_TYPES } from '../projectCatalog';
import { LAYOUT_ARCHETYPES } from './layoutArchetypes';

const scalarDataSchema = z.object({
  name: z.string().min(1).max(48),
  value: z.union([z.string().min(1).max(32), z.number()]),
});

const NUMERIC_TEXT = /^[+-]?\d+(?:\.\d+)?$/;

/** Chart numbers arrive as text often enough to be worth recovering: "84", "1,200", "38%". */
function toChartNumber(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const cleaned = value
    .trim()
    .replace(/[\s,_]/g, '')
    .replace(/^[$€£¥]/, '')
    .replace(/%$/, '');
  return NUMERIC_TEXT.test(cleaned) ? Number(cleaned) : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Chart blocks come back with two recurring packaging slips: a lone 2D series
 * flattened to [1,2,3] instead of [[1,2,3]], and numbers quoted as text. Both are
 * unambiguous to undo, so normalize them instead of failing the whole plan. Values
 * that are not numeric at all stay untouched so Zod still reports a real issue.
 */
function normalizeChartData(value: unknown): unknown {
  if (!isRecord(value) || !('xAxis' in value) || !Array.isArray(value.series)) {
    return value;
  }

  const series: unknown[] = value.series;
  if (series.length === 0) {
    return value;
  }

  if (series.every((item) => typeof toChartNumber(item) === 'number')) {
    return { ...value, series: [series.map(toChartNumber)] };
  }

  return {
    ...value,
    series: series.map((entry) => {
      if (Array.isArray(entry)) {
        return entry.map(toChartNumber);
      }
      if (isRecord(entry) && Array.isArray(entry.data)) {
        return { ...entry, data: entry.data.map(toChartNumber) };
      }
      return entry;
    }),
  };
}

const twoDimDataSchema = z.object({
  xAxis: z.array(z.string().min(1).max(48)).min(1).max(24),
  series: z.array(z.array(z.number()).min(1).max(24)).min(1).max(8),
});

const threeDimDataSchema = z.object({
  xAxis: z.array(z.string().min(1).max(48)).min(1).max(24),
  series: z
    .array(
      z.object({
        name: z.string().min(1).max(40),
        data: z.array(z.number()).min(1).max(24),
      }),
    )
    .min(1)
    .max(8),
});

const pageDataSchema = z.preprocess(
  normalizeChartData,
  z.union([scalarDataSchema, twoDimDataSchema, threeDimDataSchema]),
);

const pageSchema = z.object({
  page: z.number().int().min(1).max(12),
  data: z.array(pageDataSchema).min(1).max(12),
  prompt: z.string().min(1).max(400),
  description: z.string().min(1).max(600),
  name: z.string().min(1).max(60).optional(),
  headline: z.string().max(120).optional(),
  subheadline: z.string().max(180).optional(),
  coreMessage: z.string().max(280).optional(),
  /** Unknown values are dropped (not rejected); normalize assigns a fallback. */
  layout: z.enum(LAYOUT_ARCHETYPES).optional().catch(undefined),
});

export const CreationPlanSchema = z.object({
  projectName: z.string().min(1).max(120),
  projectType: z.preprocess(
    (value) => (value === 'deck' ? 'presentation' : value),
    z.enum(PROJECT_TYPES),
  ),
  pages: z.array(pageSchema).min(1).max(12),
});

export type CreationPlanSchemaType = z.infer<typeof CreationPlanSchema>;
