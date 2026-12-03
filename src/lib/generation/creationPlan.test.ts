import { describe, expect, it } from 'vitest';
import { MAX_AUTO_PAGES, normalizeCreationPlan } from './creationPlan';
import { CreationPlanSchema } from './creationPlanSchema';
import type { CreationPlan, GenerateInput } from './types';

const baseInput: GenerateInput = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 'auto',
  prompt: 'quarterly growth',
};

function makePages(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    page: index + 1,
    prompt: `page ${index + 1}`,
    description: `describes page ${index + 1}`,
    data: [],
  }));
}

describe('creation plan page count', () => {
  it('caps auto plans at the auto page limit', () => {
    const plan = {
      projectName: 'Growth',
      projectType: 'presentation',
      pages: makePages(MAX_AUTO_PAGES + 3),
    } as CreationPlan;
    expect(normalizeCreationPlan(plan, baseInput).pages).toHaveLength(MAX_AUTO_PAGES);
  });

  it('trims to the requested page count', () => {
    const plan = { projectName: 'Growth', projectType: 'presentation', pages: makePages(5) } as CreationPlan;
    expect(normalizeCreationPlan(plan, { ...baseInput, pageCount: 3 }).pages).toHaveLength(3);
  });

  it('pads up to the requested page count when the model returns too few', () => {
    const plan = { projectName: 'Growth', projectType: 'presentation', pages: makePages(2) } as CreationPlan;
    const pages = normalizeCreationPlan(plan, { ...baseInput, pageCount: 4 }).pages;
    expect(pages).toHaveLength(4);
    expect(pages.map((page) => page.page)).toEqual([1, 2, 3, 4]);
    expect(pages[3].description).toBeTruthy();
  });
});

describe('creation plan projectType', () => {
  it('derives projectType from artboard when provided', () => {
    const plan = {
      projectName: 'Growth',
      projectType: 'poster',
      pages: makePages(2),
    } as CreationPlan;
    const normalized = normalizeCreationPlan(plan, {
      ...baseInput,
      artboard: { width: 1920, height: 1080 },
      pageCount: 2,
    });
    expect(normalized.projectType).toBe('presentation');
  });

  it('uses others for custom artboard sizes', () => {
    const plan = {
      projectName: 'Growth',
      projectType: 'poster',
      pages: makePages(1),
    } as CreationPlan;
    const normalized = normalizeCreationPlan(plan, {
      ...baseInput,
      artboard: { width: 721, height: 901 },
      pageCount: 1,
    });
    expect(normalized.projectType).toBe('others');
  });
});

describe('creation plan page data', () => {
  it('accepts a single 2D series written as a flat number array', () => {
    const result = CreationPlanSchema.safeParse({
      projectName: 'Open-Source Large Language Model Market Analysis',
      projectType: 'poster',
      pages: [
        {
          page: 1,
          prompt: 'Energetic 4:5 market intelligence poster',
          description:
            'Open-weight models are converging on proprietary-grade reasoning and coding performance.',
          data: [
            { name: 'Active model families tracked', value: 24 },
            { name: 'Average quality-cost advantage', value: '38%' },
            {
              xAxis: ['Llama 3.1', 'Qwen2.5', 'Mistral', 'Gemma 2', 'DeepSeek'],
              series: [
                { name: 'Reasoning score', data: [84, 87, 82, 79, 89] },
                { name: 'Coding score', data: [81, 88, 84, 76, 92] },
              ],
            },
            {
              xAxis: ['Llama 3.1', 'Qwen2.5', 'Mistral', 'Gemma 2', 'DeepSeek'],
              series: [42, 31, 18, 14, 22],
            },
            {
              xAxis: [
                'Model quality',
                'Inference efficiency',
                'Ecosystem maturity',
                'License flexibility',
                'Enterprise support',
              ],
              series: [28, 24, 21, 17, 10],
            },
          ],
        },
      ],
    });

    expect(result.success).toBe(true);
    if (!result.success) {
      return;
    }
    const charts = result.data.pages[0].data.filter(
      (item): item is { xAxis: string[]; series: number[][] } =>
        'xAxis' in item && Array.isArray(item.series) && Array.isArray(item.series[0]),
    );
    expect(charts).toHaveLength(2);
    expect(charts[0].series).toEqual([[42, 31, 18, 14, 22]]);
    expect(charts[1].series).toEqual([[28, 24, 21, 17, 10]]);
  });

  it('coerces chart numbers written as text', () => {
    const result = CreationPlanSchema.safeParse({
      projectName: 'Growth',
      projectType: 'poster',
      pages: [
        {
          page: 1,
          prompt: 'bold teal',
          description: 'Revenue grew every quarter of FY25.',
          data: [
            { name: 'Churn', value: '3%' },
            { xAxis: ['a', 'b'], series: ['84', '87'] },
            { xAxis: ['a', 'b'], series: [['84', 87], [81, '88']] },
            { xAxis: ['a', 'b'], series: [{ name: 'Revenue', data: ['1,200', '38%'] }] },
          ],
        },
      ],
    });

    expect(result.success).toBe(true);
    if (!result.success) {
      return;
    }
    const [scalar, flat, nested, named] = result.data.pages[0].data;
    // Scalar values stay text: "3%" is display copy, not a chart number.
    expect(scalar).toEqual({ name: 'Churn', value: '3%' });
    expect(flat).toEqual({ xAxis: ['a', 'b'], series: [[84, 87]] });
    expect(nested).toEqual({ xAxis: ['a', 'b'], series: [[84, 87], [81, 88]] });
    expect(named).toEqual({
      xAxis: ['a', 'b'],
      series: [{ name: 'Revenue', data: [1200, 38] }],
    });
  });

  it('still rejects series values that are not numbers at all', () => {
    const result = CreationPlanSchema.safeParse({
      projectName: 'Growth',
      projectType: 'poster',
      pages: [
        {
          page: 1,
          prompt: 'bold teal',
          description: 'Revenue grew every quarter of FY25.',
          data: [{ xAxis: ['a', 'b'], series: ['n/a', 'unknown'] }],
        },
      ],
    });

    expect(result.success).toBe(false);
  });
});

describe('creation plan page description', () => {
  it('requires a description on every planned page', () => {
    const result = CreationPlanSchema.safeParse({
      projectName: 'Growth',
      projectType: 'poster',
      pages: [{ page: 1, prompt: 'bold teal', data: [{ name: 'ARR', value: 10 }] }],
    });
    expect(result.success).toBe(false);
  });

  it('keeps the planned description', () => {
    const plan: CreationPlan = {
      projectName: 'Growth',
      projectType: 'poster',
      pages: [
        {
          page: 1,
          prompt: 'bold teal',
          description: 'Revenue grew every quarter of FY25, led by enterprise renewals.',
          data: [],
        },
      ],
    };
    expect(normalizeCreationPlan(plan, baseInput).pages[0].description).toBe(
      'Revenue grew every quarter of FY25, led by enterprise renewals.',
    );
  });

  it('falls back to the page prompt when a description is missing', () => {
    const plan = {
      projectName: 'Growth',
      projectType: 'poster',
      pages: [{ page: 1, prompt: 'bold teal', data: [] }],
    } as CreationPlan;
    expect(normalizeCreationPlan(plan, baseInput).pages[0].description).toBe('bold teal');
  });
});
