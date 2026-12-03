/** Author: Mike */

import { describe, expect, it } from 'vitest';
import type { ChartElement } from './canvasModel';
import {
  collectChartColorSlots,
  collectChartColors,
  replaceChartColor,
  setChartColorSlot,
} from './chartColors';

function makeChart(overrides: Partial<ChartElement> = {}): ChartElement {
  return {
    id: 'chart-1',
    type: 'chart',
    name: 'Chart',
    chartType: 'bar',
    title: 'Title',
    seriesLabel: 'Series',
    palette: ['#4285f4', '#34a853', '#fbbc04'],
    data: {
      xAxis: ['Jan', 'Feb', 'Mar'],
      series: [
        { name: 'Revenue', data: [1, 2, 3] },
        { name: 'Cost', data: [1, 2, 3], color: '#ea4335' },
      ],
    },
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    ...overrides,
  } as ChartElement;
}

describe('collectChartColors', () => {
  it('limits palette colors to what the chart kind actually cycles through, plus overrides', () => {
    // 2 series on a series-cycled kind ('bar') only reach palette[0..1]; the
    // 3rd palette entry is unreachable and should not be shown as "in use".
    const chart = makeChart();
    expect(collectChartColors(chart)).toEqual(['#4285f4', '#34a853', '#ea4335']);
  });

  it('shows a single palette color for a single-series bar chart', () => {
    const chart = makeChart({
      chartType: 'bar',
      data: {
        xAxis: ['Jan', 'Feb', 'Mar'],
        series: [{ name: 'Revenue', data: [1, 2, 3] }],
      },
    });
    expect(collectChartColors(chart)).toEqual(['#4285f4']);
  });

  it('shows one palette color per category/row for a pie chart', () => {
    const chart = makeChart({
      chartType: 'pie',
      data: {
        xAxis: ['A', 'B', 'C', 'D'],
        series: [{ name: 'Share', data: [1, 2, 3, 4] }],
      },
    });
    expect(collectChartColors(chart)).toEqual(['#4285f4', '#34a853', '#fbbc04']);
  });

  it('reports diverging left/right role colors from chartSettings, not palette slots', () => {
    const chart = makeChart({
      chartType: 'divergingBar',
      palette: ['#111111', '#34a853', '#fbbc04', '#222222', '#7c3aed'],
      chartSettings: {
        divergingLeftColor: '#ff0000',
        divergingRightColor: '#00ff00',
      },
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [{ name: 'Net', data: [1, -1] }],
      },
    });
    // Paint path reads divergingLeftColor / divergingRightColor first.
    expect(collectChartColors(chart)).toEqual(['#ff0000', '#00ff00']);
  });

  it('uses diverging kind defaults for left/right when chartSettings omit them', () => {
    const chart = makeChart({
      chartType: 'divergingBar',
      // Distinct from the kind defaults so we prove palette slots are not used.
      palette: ['#111111', '#34a853', '#fbbc04', '#222222', '#7c3aed'],
      chartSettings: {},
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [{ name: 'Net', data: [1, -1] }],
      },
    });
    expect(collectChartColors(chart)).toEqual(['#ea4335', '#4285f4']);
  });

  it('reports no palette colors for kinds that never read the palette', () => {
    const chart = makeChart({ chartType: 'candlestick' });
    expect(collectChartColors(chart)).toEqual(['#ea4335']);
  });

  it('falls back to the full palette for kinds without a known cycling rule', () => {
    const chart = makeChart({ chartType: 'sankey' });
    expect(collectChartColors(chart)).toEqual(['#4285f4', '#34a853', '#fbbc04', '#ea4335']);
  });

  it('includes row colors, cell colors, and gradient strings while deduping repeats', () => {
    const chart = makeChart({
      palette: ['#4285f4'],
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [
          {
            name: 'Revenue',
            data: [1, 2],
            color: '#4285f4',
            pointColors: [null, 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)'],
          },
        ],
        rowColors: ['#34a853', null],
      },
    });

    expect(collectChartColors(chart)).toEqual([
      '#4285f4',
      'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)',
      '#34a853',
    ]);
  });

  it('ignores null/empty color entries', () => {
    const chart = makeChart({
      palette: [],
      data: {
        xAxis: ['Jan'],
        series: [{ name: 'Revenue', data: [1], pointColors: [null] }],
        rowColors: [null],
      },
    });

    expect(collectChartColors(chart)).toEqual([]);
  });

  it('reports area map scale low/high colors instead of palette slots', () => {
    const chart = makeChart({
      chartType: 'map',
      palette: ['#4285f4', '#34a853', '#fbbc04', '#ea4335'],
      chartSettings: {
        visualMapMinColor: '#fff0f0',
        visualMapMaxColor: '#cc0000',
      },
      data: {
        xAxis: ['CA', 'NY'],
        series: [{ name: 'GDP', data: [1, 2] }],
      },
    });

    expect(collectChartColors(chart)).toEqual(['#fff0f0', '#cc0000']);
  });

  it('falls back to default area map scale colors when unset', () => {
    const chart = makeChart({
      chartType: 'map',
      palette: ['#4285f4', '#34a853', '#fbbc04'],
      data: {
        xAxis: ['CA'],
        series: [{ name: 'GDP', data: [1] }],
      },
    });

    expect(collectChartColors(chart)).toEqual(['#eef3fd', '#4285f4']);
  });

  it('reports heatmap scale low/high colors instead of the full palette', () => {
    for (const chartType of ['heatmap', 'calendarHeatmap', 'verticalCalendarHeatmap'] as const) {
      const chart = makeChart({
        chartType,
        palette: ['#4285f4', '#34a853', '#fbbc04', '#ea4335'],
        chartSettings: {
          visualMapMinColor: '#eeffee',
          visualMapMaxColor: '#00aa00',
        },
        data: {
          xAxis: ['Mon', 'Tue'],
          series: [{ name: 'Morning', data: [1, 2] }],
        },
      });

      expect(collectChartColors(chart)).toEqual(['#eeffee', '#00aa00']);
    }
  });
});

describe('replaceChartColor', () => {
  it('replaces a palette color everywhere it appears', () => {
    const chart = makeChart({ palette: ['#4285f4', '#34a853', '#4285f4'] });
    const patch = replaceChartColor(chart, '#4285f4', '#ffffff');

    expect(patch.palette).toEqual(['#ffffff', '#34a853', '#ffffff']);
  });

  it('materializes a palette color onto series.color for series-cycled charts (like the data table)', () => {
    const gradient = 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)';
    const chart = makeChart({
      chartType: 'bar',
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [
          { name: 'Revenue', data: [1, 2] },
          { name: 'Cost', data: [3, 4] },
        ],
      },
    });

    const patch = replaceChartColor(chart, '#4285f4', gradient);

    expect(patch.palette?.[0]).toBe(gradient);
    // Series 0 was drawing from palette[0] with no override — write series.color
    // so gradients go through cssColorToEchartsPaint (same as data-table column color).
    expect(patch.data?.series[0].color).toBe(gradient);
    expect(patch.data?.series[1].color).toBeUndefined();
  });

  it('materializes a palette color onto rowColors for row-cycled charts', () => {
    const gradient = 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)';
    const chart = makeChart({
      chartType: 'pie',
      data: {
        xAxis: ['A', 'B', 'C'],
        series: [{ name: 'Share', data: [1, 2, 3] }],
      },
    });

    const patch = replaceChartColor(chart, '#34a853', gradient);

    expect(patch.palette?.[1]).toBe(gradient);
    expect(patch.data?.rowColors).toEqual([null, gradient, null]);
  });

  it('replaces a series color override and leaves other series untouched', () => {
    const chart = makeChart();
    const patch = replaceChartColor(chart, '#ea4335', '#111111');

    // Series 0 still materializes palette[0] only when that color is replaced;
    // replacing the Cost override must not invent a color on Revenue.
    expect(patch.data?.series[0].color).toBeUndefined();
    expect(patch.data?.series[1].color).toBe('#111111');
  });

  it('replaces matching row colors and cell (point) colors, preserving nulls', () => {
    const chart = makeChart({
      palette: ['#4285f4'],
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [
          {
            name: 'Revenue',
            data: [1, 2],
            pointColors: ['#4285f4', null],
          },
        ],
        rowColors: ['#4285f4', '#34a853'],
      },
    });

    const patch = replaceChartColor(chart, '#4285f4', '#gradient-swap');

    expect(patch.palette).toEqual(['#gradient-swap']);
    expect(patch.data?.series[0].pointColors).toEqual(['#gradient-swap', null]);
    expect(patch.data?.rowColors).toEqual(['#gradient-swap', '#34a853']);
  });

  it('replaces a gradient CSS string used as a color value', () => {
    const gradient = 'radial-gradient(circle, #ff0000 0%, #0000ff 100%)';
    const chart = makeChart({
      palette: [gradient],
      data: {
        xAxis: ['Jan'],
        series: [{ name: 'Revenue', data: [1], color: gradient }],
      },
    });

    const nextGradient = 'linear-gradient(90deg, #000000 0%, #ffffff 100%)';
    const patch = replaceChartColor(chart, gradient, nextGradient);

    expect(patch.palette).toEqual([nextGradient]);
    expect(patch.data?.series[0].color).toBe(nextGradient);
  });

  it('replaces area map scale colors on chartSettings, not palette slots', () => {
    const chart = makeChart({
      chartType: 'map',
      palette: ['#4285f4', '#34a853', '#fbbc04'],
      chartSettings: {
        visualMapMinColor: '#fff0f0',
        visualMapMaxColor: '#cc0000',
      },
      data: {
        xAxis: ['CA'],
        series: [{ name: 'GDP', data: [1] }],
      },
    });

    const patch = replaceChartColor(chart, '#fff0f0', '#111111');

    expect(patch.chartSettings?.visualMapMinColor).toBe('#111111');
    expect(patch.chartSettings?.visualMapMaxColor).toBe('#cc0000');
    expect(patch.palette).toEqual(['#4285f4', '#34a853', '#fbbc04']);
  });

  it('replaces heatmap scale colors on chartSettings, not palette slots', () => {
    const chart = makeChart({
      chartType: 'heatmap',
      palette: ['#4285f4', '#34a853', '#fbbc04'],
      chartSettings: {
        visualMapMinColor: '#eeffee',
        visualMapMaxColor: '#00aa00',
      },
      data: {
        xAxis: ['Mon'],
        series: [{ name: 'Morning', data: [1] }],
      },
    });

    const patch = replaceChartColor(chart, '#00aa00', '#222222');

    expect(patch.chartSettings?.visualMapMinColor).toBe('#eeffee');
    expect(patch.chartSettings?.visualMapMaxColor).toBe('#222222');
    expect(patch.palette).toEqual(['#4285f4', '#34a853', '#fbbc04']);
  });
});

describe('collectChartColorSlots', () => {
  it('gives every series its own slot even when they share a palette color', () => {
    // 2 series over a 1-color palette both render '#2563eb'; value-based
    // swatches deduped them into one, so editing it repainted both series.
    const chart = makeChart({
      chartType: 'groupedBar',
      palette: ['#2563eb'],
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [
          { name: 'Revenue', data: [1, 2] },
          { name: 'Profit', data: [3, 4] },
        ],
      },
    });

    expect(collectChartColorSlots(chart)).toEqual([
      { label: 'Series color: Revenue', color: '#2563eb', target: { kind: 'series', seriesIndex: 0 } },
      { label: 'Series color: Profit', color: '#2563eb', target: { kind: 'series', seriesIndex: 1 } },
    ]);
  });

  it('prefers an explicit series color over the palette slot', () => {
    const slots = collectChartColorSlots(makeChart());

    expect(slots.map((slot) => slot.color)).toEqual(['#4285f4', '#ea4335']);
  });

  it('appends row and cell overrides as value swatches on series-cycled kinds', () => {
    const chart = makeChart({
      chartType: 'bar',
      palette: ['#4285f4'],
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [{ name: 'Revenue', data: [1, 2], pointColors: [null, '#7c3aed'] }],
        rowColors: ['#34a853', null],
      },
    });

    expect(collectChartColorSlots(chart)).toEqual([
      { label: 'Series color: Revenue', color: '#4285f4', target: { kind: 'series', seriesIndex: 0 } },
      { label: 'Chart color #34a853', color: '#34a853', target: { kind: 'value', color: '#34a853' } },
      { label: 'Chart color #7c3aed', color: '#7c3aed', target: { kind: 'value', color: '#7c3aed' } },
    ]);
  });

  it('ignores row colors left behind by deleted rows', () => {
    const chart = makeChart({
      chartType: 'bar',
      palette: ['#4285f4'],
      data: {
        xAxis: ['Jan'],
        series: [{ name: 'Revenue', data: [1] }],
        rowColors: [null, '#fbbc04'],
      },
    });

    expect(collectChartColorSlots(chart)).toHaveLength(1);
  });

  it('gives every category its own slot on row-cycled kinds', () => {
    const chart = makeChart({
      chartType: 'pie',
      palette: ['#2563eb', '#f59e0b', '#0d9488'],
      data: {
        xAxis: ['A', 'B', 'C', 'D'],
        series: [{ name: 'Share', data: [1, 2, 3, 4] }],
      },
    });

    // Row 3 wraps back to palette[0]; it must not merge with row 0.
    expect(collectChartColorSlots(chart)).toEqual([
      { label: 'Category color: A', color: '#2563eb', target: { kind: 'row', rowIndex: 0, pointSeriesIndex: null } },
      { label: 'Category color: B', color: '#f59e0b', target: { kind: 'row', rowIndex: 1, pointSeriesIndex: null } },
      { label: 'Category color: C', color: '#0d9488', target: { kind: 'row', rowIndex: 2, pointSeriesIndex: null } },
      { label: 'Category color: D', color: '#2563eb', target: { kind: 'row', rowIndex: 3, pointSeriesIndex: null } },
    ]);
  });

  it('reports the cell color when it outranks the row color', () => {
    const chart = makeChart({
      chartType: 'pie',
      palette: ['#2563eb', '#f59e0b'],
      data: {
        xAxis: ['A', 'B'],
        series: [{ name: 'Share', data: [1, 2], pointColors: ['#111111', null] }],
        rowColors: ['#999999', null],
      },
    });

    expect(collectChartColorSlots(chart)[0]).toEqual({
      label: 'Category color: A',
      color: '#111111',
      target: { kind: 'row', rowIndex: 0, pointSeriesIndex: 0 },
    });
  });

  it('caps gauge ring slots at the three arcs it renders', () => {
    const chart = makeChart({
      chartType: 'gaugeRing',
      palette: ['#2563eb', '#f59e0b', '#0d9488', '#dc2626'],
      data: {
        xAxis: ['A', 'B', 'C', 'D', 'E'],
        series: [{ name: 'Share', data: [1, 2, 3, 4, 5] }],
      },
    });

    expect(collectChartColorSlots(chart)).toHaveLength(3);
  });

  it('keeps value-based swatches for node-colored and visualMap kinds', () => {
    const sankey = makeChart({ chartType: 'sankey' });
    expect(collectChartColorSlots(sankey).map((slot) => slot.target)).toEqual(
      collectChartColors(sankey).map((color) => ({ kind: 'value', color })),
    );

    const heatmap = makeChart({
      chartType: 'heatmap',
      chartSettings: { visualMapMinColor: '#eeffee', visualMapMaxColor: '#00aa00' },
    });
    expect(collectChartColorSlots(heatmap).map((slot) => slot.target)).toEqual(
      collectChartColors(heatmap).map((color) => ({ kind: 'value', color })),
    );
  });

  it('exposes independent left/right setting slots for diverging bar', () => {
    const chart = makeChart({
      chartType: 'divergingBar',
      palette: ['#111111', '#34a853', '#fbbc04', '#222222'],
      chartSettings: {
        divergingLeftColor: '#ff0000',
        divergingRightColor: '#00ff00',
      },
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [{ name: 'Net', data: [1, -1] }],
      },
    });

    expect(collectChartColorSlots(chart)).toEqual([
      {
        label: 'Left bars',
        color: '#ff0000',
        target: { kind: 'setting', key: 'divergingLeftColor' },
      },
      {
        label: 'Right bars',
        color: '#00ff00',
        target: { kind: 'setting', key: 'divergingRightColor' },
      },
    ]);
  });
});

describe('setChartColorSlot', () => {
  it('writes one series without touching the others that share its color', () => {
    const chart = makeChart({
      chartType: 'groupedBar',
      palette: ['#2563eb'],
      data: {
        xAxis: ['Jan'],
        series: [
          { name: 'Revenue', data: [1] },
          { name: 'Profit', data: [2] },
        ],
      },
    });
    const [first] = collectChartColorSlots(chart);

    const patch = setChartColorSlot(chart, first, '#000000');

    expect(patch.data?.series[0].color).toBe('#000000');
    expect(patch.data?.series[1].color).toBeUndefined();
    expect(patch.palette).toBeUndefined();
  });

  it('accepts a gradient on a series slot so it renders through series.color', () => {
    const gradient = 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)';
    const chart = makeChart();
    const [first] = collectChartColorSlots(chart);

    expect(setChartColorSlot(chart, first, gradient).data?.series[0].color).toBe(gradient);
  });

  it('writes one row without touching other rows that wrap to the same palette slot', () => {
    const chart = makeChart({
      chartType: 'pie',
      palette: ['#2563eb', '#f59e0b', '#0d9488'],
      data: {
        xAxis: ['A', 'B', 'C', 'D'],
        series: [{ name: 'Share', data: [1, 2, 3, 4] }],
      },
    });
    const [first] = collectChartColorSlots(chart);

    const patch = setChartColorSlot(chart, first, '#000000');

    expect(patch.data?.rowColors).toEqual(['#000000', null, null, null]);
  });

  it('moves the cell color too when it is the one being displayed', () => {
    const chart = makeChart({
      chartType: 'pie',
      palette: ['#2563eb', '#f59e0b'],
      data: {
        xAxis: ['A', 'B'],
        series: [{ name: 'Share', data: [1, 2], pointColors: ['#111111', '#222222'] }],
      },
    });
    const [first] = collectChartColorSlots(chart);

    const patch = setChartColorSlot(chart, first, '#000000');

    expect(patch.data?.series[0].pointColors).toEqual(['#000000', '#222222']);
    expect(patch.data?.rowColors?.[0]).toBe('#000000');
  });

  it('still find-replaces for value slots', () => {
    const chart = makeChart({ chartType: 'sankey', palette: ['#4285f4', '#4285f4'] });
    const [first] = collectChartColorSlots(chart);

    expect(setChartColorSlot(chart, first, '#000000').palette).toEqual(['#000000', '#000000']);
  });

  it('writes diverging left/right into chartSettings without touching the palette', () => {
    const chart = makeChart({
      chartType: 'divergingBar',
      palette: ['#111111', '#34a853', '#fbbc04', '#222222'],
      chartSettings: {
        divergingLeftColor: '#ff0000',
        divergingRightColor: '#00ff00',
      },
      data: {
        xAxis: ['Jan', 'Feb'],
        series: [{ name: 'Net', data: [1, -1] }],
      },
    });
    const [, right] = collectChartColorSlots(chart);

    const patch = setChartColorSlot(chart, right, '#0000ff');

    expect(patch.chartSettings?.divergingRightColor).toBe('#0000ff');
    expect(patch.chartSettings?.divergingLeftColor).toBe('#ff0000');
    expect(patch.palette).toBeUndefined();
    expect(patch.data).toBeUndefined();
  });
});

describe('fixed-role color slots', () => {
  it('maps candlestick swatches onto the rising/falling settings the renderer reads', () => {
    const chart = makeChart({
      chartType: 'candlestick',
      chartSettings: { candlestickRisingColor: '#00aa00', candlestickFallingColor: '#aa0000' },
    });

    const slots = collectChartColorSlots(chart);
    expect(slots.map((slot) => slot.color)).toEqual(['#00aa00', '#aa0000']);
    expect(slots.map((slot) => slot.target)).toEqual([
      { kind: 'setting', key: 'candlestickRisingColor' },
      { kind: 'setting', key: 'candlestickFallingColor' },
    ]);

    const patch = setChartColorSlot(chart, slots[0]!, '#123456');
    expect(patch.chartSettings?.candlestickRisingColor).toBe('#123456');
    expect(patch.palette).toBeUndefined();
  });

  it('falls back to the renderer defaults when candlestick settings are unset', () => {
    const slots = collectChartColorSlots(makeChart({ chartType: 'candlestick' }));
    expect(slots.map((slot) => slot.color)).toEqual(['#34a853', '#ea4335']);
  });

  it('splits mapLines into a settings-backed route color and a palette-backed point color', () => {
    const chart = makeChart({
      chartType: 'mapLines',
      palette: ['#111111', '#222222', '#333333', '#444444'],
      chartSettings: { mapLineColor: '#abcdef' },
    });

    const slots = collectChartColorSlots(chart);
    expect(slots.map((slot) => slot.color)).toEqual(['#abcdef', '#444444']);
    expect(slots[0]?.target).toEqual({ kind: 'setting', key: 'mapLineColor' });
    expect(slots[1]?.target).toEqual({ kind: 'value', color: '#444444' });

    expect(setChartColorSlot(chart, slots[0]!, '#0f0f0f').chartSettings?.mapLineColor).toBe(
      '#0f0f0f',
    );
    expect(setChartColorSlot(chart, slots[1]!, '#0f0f0f').palette).toEqual([
      '#111111',
      '#222222',
      '#333333',
      '#0f0f0f',
    ]);
  });

  it('exposes node and link colors for node-link trees instead of the whole palette', () => {
    const chart = makeChart({
      chartType: 'radialTree',
      chartSettings: { treeNodeColor: '#10b981' },
    });

    const slots = collectChartColorSlots(chart);
    expect(slots.map((slot) => slot.label)).toEqual(['Nodes', 'Links']);
    expect(slots.map((slot) => slot.color)).toEqual(['#10b981', '#c6d2e8']);
    expect(setChartColorSlot(chart, slots[1]!, '#999999').chartSettings?.treeLineColor).toBe(
      '#999999',
    );
  });

  it('gives a sunburst one swatch per ring in level mode', () => {
    const chart = makeChart({
      chartType: 'sunburstLevel',
      palette: ['#aaaaaa', '#bbbbbb', '#cccccc'],
      data: {
        xAxis: ['A/x/1', 'A/y', 'B/z/2'],
        series: [{ name: 'Value', data: [1, 2, 3] }],
      },
      chartSettings: { sunburstColorMode: 'level', sunburstLevelColors: [null, '#ff00ff'] },
    });

    const slots = collectChartColorSlots(chart);
    expect(slots.map((slot) => slot.label)).toEqual(['Ring 1', 'Ring 2', 'Ring 3']);
    expect(slots.map((slot) => slot.color)).toEqual(['#aaaaaa', '#ff00ff', '#cccccc']);

    const patch = setChartColorSlot(chart, slots[2]!, '#010101');
    expect(patch.chartSettings?.sunburstLevelColors).toEqual([null, '#ff00ff', '#010101']);
  });

  it('gives a sunburst one swatch per second-level branch in group mode', () => {
    const chart = makeChart({
      chartType: 'sunburst',
      palette: ['#aaaaaa', '#bbbbbb'],
      data: {
        xAxis: ['Root/Sales/EU', 'Root/Sales/US', 'Root/Ops/EU'],
        series: [{ name: 'Value', data: [1, 2, 3] }],
      },
      chartSettings: { sunburstColorMode: 'group' },
    });

    const slots = collectChartColorSlots(chart);
    expect(slots.map((slot) => slot.label)).toEqual([
      'Branch color: Sales',
      'Branch color: Ops',
    ]);
    expect(slots.map((slot) => slot.color)).toEqual(['#aaaaaa', '#bbbbbb']);

    const patch = setChartColorSlot(chart, slots[1]!, '#020202');
    expect(patch.chartSettings?.sunburstGroupColors).toMatchObject({ Ops: '#020202' });
  });
});
