/** Author: Mike */

import { describe, expect, it } from 'vitest';
import { createFromString } from 'zrender/lib/tool/path.js';
import type { CanvasElementPatch, ChartElement, ChartPatternPresetId } from './canvasModel';
import { collectChartColorSlots, type ChartColorSlot } from './chartColors';
import * as chartPatterns from './chartPatterns';

type PatternSlotApi = {
  chartPatternForColorSlot: (
    element: ChartElement,
    slot: ChartColorSlot,
  ) => ChartPatternPresetId | null;
  setChartPatternSlot: (
    element: ChartElement,
    slot: ChartColorSlot,
    pattern: ChartPatternPresetId | null,
  ) => CanvasElementPatch;
  supportsChartPatternSlot: (element: ChartElement, slot: ChartColorSlot) => boolean;
};

const patternSlots = chartPatterns as typeof chartPatterns & PatternSlotApi;

function makeChart(chartType: ChartElement['chartType']): ChartElement {
  return {
    id: 'chart-pattern',
    type: 'chart',
    name: 'Chart',
    chartType,
    title: 'Title',
    seriesLabel: 'Value',
    palette: ['#2563eb', '#f59e0b'],
    data: {
      xAxis: ['A', 'B'],
      series: [
        { name: 'Revenue', data: [4, 7] },
        { name: 'Cost', data: [2, 3] },
      ],
    },
    x: 0,
    y: 0,
    width: 400,
    height: 280,
    rotation: 0,
  };
}

describe('chart pattern slots', () => {
  it('writes a pattern only to the selected grouped bar series', () => {
    const chart = makeChart('groupedBar');
    const [, second] = collectChartColorSlots(chart);

    expect(patternSlots.supportsChartPatternSlot(chart, second)).toBe(true);
    const patch = patternSlots.setChartPatternSlot(chart, second, 'dots');

    expect(patch.data?.series[0].pattern).toBeUndefined();
    expect(patch.data?.series[1].pattern).toBe('dots');
    expect(patternSlots.chartPatternForColorSlot({ ...chart, data: patch.data! }, second)).toBe(
      'dots',
    );
  });

  it('writes a pattern only to the selected pie row', () => {
    const chart = makeChart('pie');
    const [, second] = collectChartColorSlots(chart);

    const patch = patternSlots.setChartPatternSlot(chart, second, 'waves');

    expect(patch.data?.rowPatterns).toEqual([null, 'waves']);
  });

  it('exposes row pattern controls for funnel stages', () => {
    const chart = makeChart('funnel');
    const [, second] = collectChartColorSlots(chart);

    expect(patternSlots.supportsChartPatternSlot(chart, second)).toBe(true);
    const patch = patternSlots.setChartPatternSlot(chart, second, 'dots');
    expect(patch.data?.rowPatterns).toEqual([null, 'dots']);
  });

  it('exposes row pattern controls for pyramid stages', () => {
    const chart = makeChart('pyramid');
    const [, second] = collectChartColorSlots(chart);

    expect(patternSlots.supportsChartPatternSlot(chart, second)).toBe(true);
    const patch = patternSlots.setChartPatternSlot(chart, second, 'dots');
    expect(patch.data?.rowPatterns).toEqual([null, 'dots']);
  });

  it('writes diverging role patterns onto chartSettings', () => {
    const chart = makeChart('divergingBar');
    const [left, right] = collectChartColorSlots(chart);

    expect(patternSlots.supportsChartPatternSlot(chart, left)).toBe(true);
    expect(patternSlots.supportsChartPatternSlot(chart, right)).toBe(true);

    const leftPatch = patternSlots.setChartPatternSlot(chart, left, 'diagonal');
    expect(leftPatch.chartSettings?.divergingLeftPattern).toBe('diagonal');
    expect(leftPatch.chartSettings?.divergingRightPattern).toBeUndefined();

    const withLeft = {
      ...chart,
      chartSettings: leftPatch.chartSettings,
    };
    const rightPatch = patternSlots.setChartPatternSlot(withLeft, right, 'dots');
    expect(rightPatch.chartSettings?.divergingLeftPattern).toBe('diagonal');
    expect(rightPatch.chartSettings?.divergingRightPattern).toBe('dots');
  });

  it('exposes series pattern controls for both waterfall orientations', () => {
    for (const chartType of ['waterfall', 'horizontalWaterfall'] as const) {
      const chart = makeChart(chartType);
      const [seriesSlot] = collectChartColorSlots(chart);
      expect(seriesSlot?.target).toEqual({ kind: 'series', seriesIndex: 0 });
      expect(patternSlots.supportsChartPatternSlot(chart, seriesSlot)).toBe(true);

      const patch = patternSlots.setChartPatternSlot(chart, seriesSlot, 'waves');
      expect(patch.data?.series[0].pattern).toBe('waves');
    }
  });

  it('does not expose pattern controls for value swatches', () => {
    const chart = makeChart('groupedBar');
    chart.data.rowColors = ['#7c3aed'];
    const valueSlot = collectChartColorSlots(chart).find((slot) => slot.target.kind === 'value');
    expect(valueSlot).toBeDefined();
    expect(patternSlots.supportsChartPatternSlot(chart, valueSlot!)).toBe(false);
  });
});

describe('chart pattern presets', () => {
  it('exposes stars and horizontal instead of meander and icons', () => {
    const ids = chartPatterns.CHART_PATTERN_PRESET_IDS;
    expect(ids).toContain('stars');
    expect(ids).toContain('horizontal');
    expect(ids).not.toContain('meander');
    expect(ids).not.toContain('icons');
  });
});

describe('chart pattern icons', () => {
  it('ships every icon as a closed fill outline', () => {
    expect(chartPatterns.CHART_PATTERN_ICONS.length).toBeGreaterThan(0);
    for (const icon of chartPatterns.CHART_PATTERN_ICONS) {
      expect(icon.path.trimEnd().endsWith('Z')).toBe(true);
      expect(chartPatterns.CHART_PATTERN_PRESET_IDS).toContain(icon.id);
    }
  });

  it('parses every icon into a glyph that fills its tile', () => {
    for (const icon of chartPatterns.CHART_PATTERN_ICONS) {
      const rect = createFromString(icon.path)?.getBoundingRect();
      expect(rect, icon.id).toBeDefined();
      // A silhouette this small only reads when it spans most of the 24x24 grid.
      expect(Math.max(rect!.width, rect!.height), icon.id).toBeGreaterThan(16);
      expect(Math.min(rect!.width, rect!.height), icon.id).toBeGreaterThan(6);
      expect(rect!.x, icon.id).toBeGreaterThanOrEqual(0);
      expect(rect!.y, icon.id).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width, icon.id).toBeLessThanOrEqual(
        chartPatterns.CHART_PATTERN_ICON_VIEWPORT,
      );
      expect(rect!.y + rect!.height, icon.id).toBeLessThanOrEqual(
        chartPatterns.CHART_PATTERN_ICON_VIEWPORT,
      );
    }
  });

  it('renders icons as path symbols on the shared tile geometry', () => {
    const { draw, gap } = chartPatterns.CHART_PATTERN_ICON_TILE;
    const heart = chartPatterns.chartPatternDecal('heart', '#2563eb');

    expect(heart?.symbol).toBe(`path://${chartPatterns.chartPatternIconPath('heart')}`);
    expect(heart?.symbolKeepAspect).toBe(true);
    expect(heart?.dashArrayX).toEqual([draw, gap]);
    expect(heart?.dashArrayY).toEqual([draw, gap]);
  });

  it('ships evenodd icons as SVG image symbols so the carved hole survives', () => {
    const dollar = chartPatterns.chartPatternDecal('dollar', '#2563eb');
    expect(String(dollar?.symbol)).toMatch(/^image:\/\/data:image\/svg\+xml,/);
    expect(decodeURIComponent(String(dollar?.symbol))).toContain('fill-rule="evenodd"');
  });

  it('paints stroke Iconify icons from their original outlines', () => {
    const unhappy = chartPatterns.chartPatternIcon('unhappy');
    expect(unhappy?.label).toBe('unhappy');
    expect(unhappy?.strokes?.length).toBeGreaterThan(0);
    expect(unhappy?.strokes?.[0]?.d).toContain('10 10Z');
    const decal = chartPatterns.chartPatternDecal('unhappy', '#2563eb');
    expect(String(decal?.symbol)).toMatch(/^image:\/\/data:image\/svg\+xml,/);
    expect(decodeURIComponent(String(decal?.symbol))).toContain('M16 9v2');
  });

  it('keeps line textures free of icon path data', () => {
    expect(chartPatterns.chartPatternIconPath('dots')).toBeUndefined();
    expect(chartPatterns.chartPatternIconPath(null)).toBeUndefined();
  });
});

describe('chart pattern decals', () => {
  it('uses closed vector paths for filled custom symbols', () => {
    for (const pattern of ['crosshatch', 'waves', 'stars'] as const) {
      const symbol = chartPatterns.chartPatternDecal(pattern, '#2563eb')?.symbol;
      expect(typeof symbol === 'string' ? symbol.endsWith('Z') : false).toBe(true);
    }
  });

  it('uses deliberate symbol sizes and spacing', () => {
    const dots = chartPatterns.chartPatternDecal('dots', '#2563eb');
    expect(dots?.symbolSize).toBe(1);
    expect(dots?.dashArrayX).toEqual([7, 3]);
    expect(dots?.dashArrayY).toEqual([7, 3]);

    const diagonal = chartPatterns.chartPatternDecal('diagonal', '#2563eb');
    expect(diagonal?.symbolSize).toBe(1);
    expect(diagonal?.dashArrayY).toEqual([7, 3]);

    const waves = chartPatterns.chartPatternDecal('waves', '#2563eb');
    expect(waves?.dashArrayX).toEqual([16, 4]);
    expect(waves?.dashArrayY).toEqual([10, 3]);

    const crosshatch = chartPatterns.chartPatternDecal('crosshatch', '#2563eb');
    expect(crosshatch?.symbolSize).toBe(1);
    expect(crosshatch?.dashArrayX).toEqual([7, 3]);
    expect(crosshatch?.dashArrayY).toEqual([7, 3]);

    const stars = chartPatterns.chartPatternDecal('stars', '#2563eb');
    expect(stars?.symbolSize).toBe(1);
    expect(stars?.dashArrayX).toEqual([8, 3]);
    expect(stars?.dashArrayY).toEqual([8, 3]);
    expect(String(stars?.symbol)).toMatch(/^path:\/\//);

    const horizontal = chartPatterns.chartPatternDecal('horizontal', '#2563eb');
    expect(horizontal?.symbolSize).toBe(1);
    expect(horizontal?.dashArrayX).toEqual([1, 0]);
    expect(horizontal?.dashArrayY).toEqual([7, 3]);
    expect(horizontal?.rotation ?? 0).toBe(0);

    const diamonds = chartPatterns.chartPatternDecal('diamonds', '#2563eb');
    expect(diamonds?.symbolSize).toBe(1);
    expect(diamonds?.dashArrayX).toEqual([7, 3]);
    expect(diamonds?.dashArrayY).toEqual([7, 3]);
  });

  it('scales dash arrays while preserving solid-band zeros', () => {
    const dots = chartPatterns.chartPatternDecal('dots', '#2563eb', 2);
    expect(dots?.dashArrayX).toEqual([14, 6]);
    expect(dots?.dashArrayY).toEqual([14, 6]);

    const horizontal = chartPatterns.chartPatternDecal('horizontal', '#2563eb', 2);
    expect(horizontal?.dashArrayX).toEqual([2, 0]);
    expect(horizontal?.dashArrayY).toEqual([14, 6]);
  });
});
