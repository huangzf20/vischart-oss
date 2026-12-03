/**
 * Smoke tests: every registered chart kind builds a valid ECharts option
 * from its default sample data without throwing.
 * Author: Mike
 */
import { describe, expect, it, vi } from 'vitest';
import type { ChartElement } from './canvasModel';
import {
  buildChartOption,
  lineEndArrowRotate,
  prepareWaterfallDisplay,
  resolveChartVisualScale,
} from './chartOptions';
import { getDefaultChartSettings, settingsFieldsFor } from './chartSettings';
import { chartTypeDefs, getChartTypeDef } from './chartTypes';

vi.mock('./geoMaps', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./geoMaps')>();
  return {
    ...actual,
    isMapScopeRegistered: () => true,
    resolveRegionName: (_mapName: string, name: string) => name.trim() || null,
  };
});

function chartElementFor(def: (typeof chartTypeDefs)[number]): ChartElement {
  return {
    id: `test-${def.kind}`,
    type: 'chart',
    name: def.label,
    x: 0,
    y: 0,
    width: 420,
    height: 280,
    rotation: 0,
    chartType: def.kind,
    title: def.defaultTitle,
    seriesLabel: def.defaultSeriesLabel,
    palette: ['#4285f4', '#34a853', '#fbbc04', '#ea4335', '#7c3aed'],
    data: structuredClone(def.defaultData),
    chartSettings: getDefaultChartSettings(def.kind),
  };
}

describe('buildChartOption', () => {
  it.each(chartTypeDefs.map((def) => [def.kind, def] as const))(
    'builds an option for %s',
    (_kind, def) => {
      const option = buildChartOption(chartElementFor(def));
      expect(option).toBeTruthy();
      expect(option.backgroundColor ?? 'transparent').toBeDefined();
    },
  );

  it.each(chartTypeDefs.map((def) => [def.kind, def] as const))(
    'builds a compact export option for %s',
    (_kind, def) => {
      const option = buildChartOption(chartElementFor(def), true, true);
      expect(option).toBeTruthy();
      expect(option.animation).toBe(false);
    },
  );

  it('sizes halfDonut from the element frame so the arc fills the box', () => {
    const def = chartTypeDefs.find((entry) => entry.kind === 'halfDonut');
    if (!def) {
      throw new Error('halfDonut def missing');
    }
    const element = chartElementFor(def);
    element.width = 420;
    element.height = 200;
    element.chartSettings = { showLegend: true, showValueLabels: true };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      center?: [number, number];
      radius?: [number, number];
    }>;
    const pie = series[0];
    expect(Array.isArray(pie.center)).toBe(true);
    expect(typeof pie.center?.[0]).toBe('number');
    expect(typeof pie.center?.[1]).toBe('number');
    expect(Array.isArray(pie.radius)).toBe(true);
    expect(pie.radius?.[1]).toBeGreaterThan(60);
    // Flat edge should sit near the legend, not mid-frame.
    expect(pie.center?.[1]).toBeGreaterThan(element.height * 0.55);
  });

  it('pie charts apply configurable borderRadius and padAngle', () => {
    const element = chartElementFor(getChartTypeDef('donut'));
    element.chartSettings = {
      ...getDefaultChartSettings('donut'),
      borderRadius: 16,
      padAngle: 2,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      padAngle?: number;
      itemStyle?: { borderRadius?: number };
    }>;
    expect(series[0]?.itemStyle?.borderRadius).toBe(16);
    expect(series[0]?.padAngle).toBe(2);
  });

  it('applies a series pattern decal to one grouped bar series', () => {
    const element = chartElementFor(getChartTypeDef('groupedBar'));
    element.data.series = [
      { name: 'Revenue', data: [10, 20, 30], pattern: 'dots' },
      { name: 'Cost', data: [6, 12, 18] },
    ];

    const option = buildChartOption(element);
    const series = option.series as Array<{
      itemStyle?: { decal?: { symbol?: string; dashArrayX?: number[] } };
    }>;

    expect(series[0]?.itemStyle?.decal?.symbol).toBe('circle');
    expect(series[0]?.itemStyle?.decal?.dashArrayX).toEqual([7, 3]);
    expect(series[1]?.itemStyle?.decal).toBeUndefined();
  });

  it('scales pattern decals from chartSettings.patternScale', () => {
    const element = chartElementFor(getChartTypeDef('groupedBar'));
    element.data.series = [
      { name: 'Revenue', data: [10, 20, 30], pattern: 'dots' },
      { name: 'Cost', data: [6, 12, 18] },
    ];
    element.chartSettings = {
      ...getDefaultChartSettings('groupedBar'),
      patternScale: 2,
    };

    const option = buildChartOption(element);
    const series = option.series as Array<{
      itemStyle?: { decal?: { dashArrayX?: number[] } };
    }>;

    expect(series[0]?.itemStyle?.decal?.dashArrayX).toEqual([14, 6]);
  });

  it('applies row pattern decals independently to pie slices', () => {
    const element = chartElementFor(getChartTypeDef('pie'));
    element.data = {
      xAxis: ['A', 'B', 'C'],
      series: [{ name: 'Share', data: [5, 3, 2] }],
      rowPatterns: ['diagonal', null, 'waves'],
    };

    const option = buildChartOption(element);
    const data = (
      option.series as Array<{
        data?: Array<{ itemStyle?: { decal?: { rotation?: number; symbol?: string } } }>;
      }>
    )[0]?.data;

    expect(data?.[0]?.itemStyle?.decal?.rotation).toBeCloseTo(-Math.PI / 4);
    expect(data?.[1]?.itemStyle?.decal).toBeUndefined();
    expect(data?.[2]?.itemStyle?.decal?.symbol).toMatch(/^path:\/\//);
  });

  it('applies row pattern decals independently to funnel stages', () => {
    const element = chartElementFor(getChartTypeDef('funnel'));
    element.data = {
      xAxis: ['A', 'B', 'C'],
      series: [{ name: 'Pipeline', data: [50, 30, 10] }],
      rowPatterns: ['diagonal', null, 'waves'],
    };

    const option = buildChartOption(element);
    const data = (
      option.series as Array<{
        data?: Array<{ itemStyle?: { decal?: { rotation?: number; symbol?: string } } }>;
      }>
    )[0]?.data;

    expect(data?.[0]?.itemStyle?.decal?.rotation).toBeCloseTo(-Math.PI / 4);
    expect(data?.[1]?.itemStyle?.decal).toBeUndefined();
    expect(data?.[2]?.itemStyle?.decal?.symbol).toMatch(/^path:\/\//);
  });

  it('applies a series pattern decal to waterfall bars', () => {
    for (const kind of ['waterfall', 'horizontalWaterfall'] as const) {
      const element = chartElementFor(getChartTypeDef(kind));
      element.data.series = [{ name: 'Flow', data: [10, 5, -3, 12], pattern: 'dots' }];

      const option = buildChartOption(element);
      const series = option.series as Array<{
        name?: string;
        itemStyle?: { decal?: { symbol?: string; dashArrayX?: number[] } };
      }>;
      const bars = series.find((entry) => entry.name === 'Flow');

      expect(bars?.itemStyle?.decal?.symbol).toBe('circle');
      expect(bars?.itemStyle?.decal?.dashArrayX).toEqual([7, 3]);
    }
  });

  it('applies diverging left/right pattern decals by bar sign', () => {
    const element = chartElementFor(getChartTypeDef('divergingBar'));
    element.data = {
      xAxis: ['A', 'B', 'C'],
      series: [{ name: 'Delta', data: [-4, 6, -2] }],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('divergingBar'),
      divergingLeftPattern: 'diagonal',
      divergingRightPattern: 'dots',
    };

    const option = buildChartOption(element);
    const data = (
      option.series as Array<{
        data?: Array<{ itemStyle?: { decal?: { symbol?: string; rotation?: number } } }>;
      }>
    )[0]?.data;

    expect(data?.[0]?.itemStyle?.decal?.rotation).toBeCloseTo(-Math.PI / 4);
    expect(data?.[1]?.itemStyle?.decal?.symbol).toBe('circle');
    expect(data?.[2]?.itemStyle?.decal?.rotation).toBeCloseTo(-Math.PI / 4);
  });

  it('pie charts apply custom value label font style', () => {
    const element = chartElementFor(getChartTypeDef('pie'));
    element.chartSettings = {
      ...getDefaultChartSettings('pie'),
      valueLabelStyle: { color: '#ff0000', fontSize: 14, fontFamily: 'Georgia' },
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      label?: { color?: string; fontSize?: number; fontFamily?: string };
    }>;
    expect(series[0]?.label?.color).toBe('#ff0000');
    expect(series[0]?.label?.fontSize).toBe(14);
    expect(series[0]?.label?.fontFamily).toBe('Georgia');
  });

  it('pyramid uses funnel series with ascending sort', () => {
    const funnel = buildChartOption(chartElementFor(getChartTypeDef('funnel')));
    const pyramid = buildChartOption(chartElementFor(getChartTypeDef('pyramid')));
    const funnelSeries = funnel.series as Array<{ type?: string; sort?: string }>;
    const pyramidSeries = pyramid.series as Array<{ type?: string; sort?: string }>;
    expect(funnelSeries[0]?.type).toBe('funnel');
    expect(funnelSeries[0]?.sort).toBe('descending');
    expect(pyramidSeries[0]?.type).toBe('funnel');
    expect(pyramidSeries[0]?.sort).toBe('ascending');
  });

  it('funnel charts apply custom value label font style', () => {
    const element = chartElementFor(getChartTypeDef('funnel'));
    element.chartSettings = {
      ...getDefaultChartSettings('funnel'),
      showValueLabels: true,
      valueLabelStyle: { color: '#ff0000', fontSize: 14, fontFamily: 'Georgia' },
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      label?: { show?: boolean; color?: string; fontSize?: number; fontFamily?: string };
    }>;
    expect(series[0]?.label?.show).toBe(true);
    expect(series[0]?.label?.color).toBe('#ff0000');
    expect(series[0]?.label?.fontSize).toBe(14);
    expect(series[0]?.label?.fontFamily).toBe('Georgia');
  });

  it('relationship and tree charts apply custom value label font style', () => {
    for (const kind of [
      'graph',
      'circularGraph',
      'sankey',
      'treeLR',
      'treemap',
      'sunburst',
      'sunburstLevel',
    ] as const) {
      const element = chartElementFor(getChartTypeDef(kind));
      element.chartSettings = {
        ...getDefaultChartSettings(kind),
        valueLabelStyle: { color: '#ff0000', fontSize: 14, fontFamily: 'Georgia' },
      };
      const option = buildChartOption(element);
      const series = option.series as Array<{
        label?: { color?: string; fontSize?: number; fontFamily?: string };
      }>;
      expect(series[0]?.label?.color).toBe('#ff0000');
      expect(series[0]?.label?.fontSize).toBe(14);
      expect(series[0]?.label?.fontFamily).toBe('Georgia');
    }
  });

  it('sunburst charts disable node click drill-down', () => {
    for (const kind of ['sunburst', 'sunburstLevel'] as const) {
      const option = buildChartOption(chartElementFor(getChartTypeDef(kind)));
      const series = option.series as Array<{ nodeClick?: boolean | string }>;
      expect(series[0]?.nodeClick).toBe(false);
    }
  });

  it('sunburst defaults to solid disk with radial labels', () => {
    const option = buildChartOption(chartElementFor(getChartTypeDef('sunburst')));
    const series = option.series as Array<{
      type?: string;
      radius?: [string | number, string | number];
      label?: { rotate?: string; show?: boolean };
      itemStyle?: { borderRadius?: number };
    }>;
    expect(series[0]?.type).toBe('sunburst');
    expect(series[0]?.radius?.[0]).toBe(0);
    expect(series[0]?.label?.rotate).toBe('radial');
    expect(series[0]?.itemStyle?.borderRadius).toBe(4);
  });

  it('sunburst solid off opens an inner hole; border style follows settings', () => {
    const element = chartElementFor(getChartTypeDef('sunburst'));
    element.chartSettings = {
      ...getDefaultChartSettings('sunburst'),
      sunburstSolid: false,
      sunburstBorderRadius: 12,
      sunburstBorderWidth: 5,
      sunburstBorderColor: '#112233',
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      radius?: [string | number, string | number];
      itemStyle?: { borderRadius?: number; borderWidth?: number; borderColor?: string };
    }>;
    expect(series[0]?.radius?.[0]).not.toBe(0);
    expect(series[0]?.itemStyle?.borderRadius).toBe(12);
    expect(series[0]?.itemStyle?.borderWidth).toBe(5);
    expect(series[0]?.itemStyle?.borderColor).toBe('#112233');
  });

  it('group color mode fades descendants lighter and keeps a neutral root', () => {
    type Node = { name: string; itemStyle?: { color?: unknown }; children?: Node[] };
    const find = (nodes: Node[], name: string): Node | undefined => {
      for (const node of nodes) {
        if (node.name === name) {
          return node;
        }
        const nested = node.children ? find(node.children, name) : undefined;
        if (nested) {
          return nested;
        }
      }
      return undefined;
    };
    const element = chartElementFor(getChartTypeDef('sunburst'));
    element.data = {
      xAxis: ['Root/GroupA/Child/Leaf', 'Root/GroupB/Other'],
      series: [{ name: 'Value', data: [3, 2] }],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('sunburst'),
      sunburstColorMode: 'group',
      sunburstGroupColors: { GroupA: '#3366cc' },
    };
    const option = buildChartOption(element);
    const roots = (option.series as Array<{ data: Node[] }>)[0]?.data ?? [];
    expect(find(roots, 'Root')?.itemStyle?.color).toBe('#e5e7eb');
    expect(find(roots, 'GroupA')?.itemStyle?.color).toBe('#3366cc');
    expect(find(roots, 'Child')?.itemStyle?.color).not.toBe('#3366cc');
    expect(find(roots, 'Child')?.itemStyle?.color).toBe('#5882d5');
  });

  it('level color mode paints one color per depth from settings', () => {
    type Node = { name: string; itemStyle?: { color?: unknown }; children?: Node[] };
    const find = (nodes: Node[], name: string): Node | undefined => {
      for (const node of nodes) {
        if (node.name === name) {
          return node;
        }
        const nested = node.children ? find(node.children, name) : undefined;
        if (nested) {
          return nested;
        }
      }
      return undefined;
    };
    const element = chartElementFor(getChartTypeDef('sunburstLevel'));
    element.data = {
      xAxis: ['Root/Group/Leaf'],
      series: [{ name: 'Value', data: [1] }],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('sunburstLevel'),
      sunburstColorMode: 'level',
      sunburstLevelColors: ['#111111', '#222222', '#333333'],
    };
    const option = buildChartOption(element);
    const roots = (option.series as Array<{ data: Node[] }>)[0]?.data ?? [];
    expect(find(roots, 'Root')?.itemStyle?.color).toBe('#111111');
    expect(find(roots, 'Group')?.itemStyle?.color).toBe('#222222');
    expect(find(roots, 'Leaf')?.itemStyle?.color).toBe('#333333');
  });

  it('Groups chart can switch to level coloring via sunburstColorMode', () => {
    type Node = { name: string; itemStyle?: { color?: unknown }; children?: Node[] };
    const find = (nodes: Node[], name: string): Node | undefined => {
      for (const node of nodes) {
        if (node.name === name) {
          return node;
        }
        const nested = node.children ? find(node.children, name) : undefined;
        if (nested) {
          return nested;
        }
      }
      return undefined;
    };
    const element = chartElementFor(getChartTypeDef('sunburst'));
    element.data = {
      xAxis: ['Root/Group/Leaf'],
      series: [{ name: 'Value', data: [1] }],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('sunburst'),
      sunburstColorMode: 'level',
      sunburstLevelColors: ['#111111', '#222222', '#333333'],
    };
    const option = buildChartOption(element);
    const roots = (option.series as Array<{ data: Node[] }>)[0]?.data ?? [];
    expect(find(roots, 'Root')?.itemStyle?.color).toBe('#111111');
    expect(find(roots, 'Leaf')?.itemStyle?.color).toBe('#333333');
  });

  it('explicit cell colors override sunburst auto coloring', () => {
    type Node = { name: string; itemStyle?: { color?: unknown }; children?: Node[] };
    const find = (nodes: Node[], name: string): Node | undefined => {
      for (const node of nodes) {
        if (node.name === name) {
          return node;
        }
        const nested = node.children ? find(node.children, name) : undefined;
        if (nested) {
          return nested;
        }
      }
      return undefined;
    };
    const element = chartElementFor(getChartTypeDef('sunburstLevel'));
    element.data = {
      xAxis: ['Root/Group/Leaf'],
      series: [{ name: 'Value', data: [1], pointColors: ['#ff00aa'] }],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('sunburstLevel'),
      sunburstLevelColors: ['#111111', '#222222', '#333333'],
    };
    const option = buildChartOption(element);
    const roots = (option.series as Array<{ data: Node[] }>)[0]?.data ?? [];
    expect(find(roots, 'Leaf')?.itemStyle?.color).toBe('#ff00aa');
  });

  it('sunburst applies sunburstLabelRotate from settings', () => {
    for (const [setting, expected] of [
      ['radial', 'radial'],
      ['tangential', 'tangential'],
      ['none', 0],
    ] as const) {
      const element = chartElementFor(getChartTypeDef('sunburst'));
      element.chartSettings = {
        ...getDefaultChartSettings('sunburst'),
        sunburstLabelRotate: setting,
      };
      const option = buildChartOption(element);
      const series = option.series as Array<{ label?: { rotate?: string | number } }>;
      expect(series[0]?.label?.rotate).toBe(expected);
    }
  });

  it('vertical trees rotate value labels like the ECharts TB example', () => {
    for (const kind of ['treeTB', 'treeBT'] as const) {
      const element = chartElementFor(getChartTypeDef(kind));
      const option = buildChartOption(element);
      const series = option.series as Array<{
        label?: { rotate?: number; position?: string; align?: string };
        leaves?: { label?: { rotate?: number; position?: string; align?: string } };
      }>;
      expect(series[0]?.label?.rotate).toBe(-90);
      expect(series[0]?.leaves?.label?.rotate).toBe(-90);
      if (kind === 'treeTB') {
        expect(series[0]?.label?.position).toBe('top');
        expect(series[0]?.leaves?.label?.position).toBe('bottom');
      } else {
        expect(series[0]?.label?.position).toBe('bottom');
        expect(series[0]?.leaves?.label?.position).toBe('top');
      }
    }
  });

  it('hierarchy trees apply node size and color from settings', () => {
    const element = chartElementFor(getChartTypeDef('treeLR'));
    // Reference 420×280 keeps visual scale at 1; few leaves avoid dense shrink.
    element.data = {
      xAxis: ['a/b/one', 'a/b/two', 'a/c/three'],
      series: [{ name: 'Value', data: [1, 2, 3] }],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('treeLR'),
      showTitle: false,
      treeNodeSize: 16,
      treeNodeColor: '#ff00aa',
      treeLineColor: '#112233',
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      symbolSize?: number;
      itemStyle?: { color?: unknown; borderColor?: unknown };
      lineStyle?: { color?: unknown };
    }>;
    expect(series[0]?.symbolSize).toBe(16);
    expect(series[0]?.itemStyle?.color).toBe('#ff00aa');
    expect(series[0]?.itemStyle?.borderColor).toBe('#ff00aa');
    expect(series[0]?.lineStyle?.color).toBe('#112233');
  });

  it('hierarchy trees shrink node size when the frame is too short for leaves', () => {
    const element = chartElementFor(getChartTypeDef('treeLR'));
    element.width = 420;
    element.height = 280;
    element.chartSettings = {
      ...getDefaultChartSettings('treeLR'),
      showTitle: false,
      treeNodeSize: 16,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{ symbolSize?: number }>;
    expect(series[0]?.symbolSize).toBeLessThan(16);
    expect(series[0]?.symbolSize).toBeGreaterThanOrEqual(4);
  });

  it('treemap paints sibling leaves under the same parent with one color', () => {
    const element = chartElementFor(getChartTypeDef('treemap'));
    element.data = {
      xAxis: ['budget/eng/api', 'budget/eng/web', 'budget/sales/crm'],
      series: [{ name: 'Value', data: [10, 20, 30] }],
    };
    const option = buildChartOption(element);
    type Node = { name?: string; children?: Node[]; itemStyle?: { color?: unknown } };
    const roots = (option.series as Array<{ data?: Node[] }>)[0]?.data ?? [];
    const find = (nodes: Node[], name: string): Node | undefined => {
      for (const node of nodes) {
        if (node.name === name) {
          return node;
        }
        const nested = node.children ? find(node.children, name) : undefined;
        if (nested) {
          return nested;
        }
      }
      return undefined;
    };
    const api = find(roots, 'api');
    const web = find(roots, 'web');
    const crm = find(roots, 'crm');
    expect(api?.itemStyle?.color).toBe(web?.itemStyle?.color);
    expect(api?.itemStyle?.color).toBeTruthy();
    expect(crm?.itemStyle?.color).not.toBe(api?.itemStyle?.color);
  });

  it('treemap leaf pointColors override the parent-group color', () => {
    const element = chartElementFor(getChartTypeDef('treemap'));
    element.data = {
      xAxis: ['budget/eng/api', 'budget/eng/web'],
      series: [{ name: 'Value', data: [10, 20], pointColors: [null, '#ff00aa'] }],
    };
    const option = buildChartOption(element);
    type Node = { name?: string; children?: Node[]; itemStyle?: { color?: unknown } };
    const roots = (option.series as Array<{ data?: Node[] }>)[0]?.data ?? [];
    const find = (nodes: Node[], name: string): Node | undefined => {
      for (const node of nodes) {
        if (node.name === name) {
          return node;
        }
        const nested = node.children ? find(node.children, name) : undefined;
        if (nested) {
          return nested;
        }
      }
      return undefined;
    };
    expect(find(roots, 'web')?.itemStyle?.color).toBe('#ff00aa');
    expect(find(roots, 'api')?.itemStyle?.color).not.toBe('#ff00aa');
  });

  it('shows the Y axis while hiding only the X axis', () => {
    const def = chartTypeDefs.find((entry) => entry.kind === 'bar');
    if (!def) {
      throw new Error('bar def missing');
    }
    const element = chartElementFor(def);
    element.chartSettings = {
      showTitle: false,
      showXAxis: false,
      showYAxis: true,
      showGridLines: false,
      barWidth: 30,
    };
    const option = buildChartOption(element);
    expect(option.title).toBeUndefined();
    const xAxis = option.xAxis as { show?: boolean };
    const yAxis = option.yAxis as { show?: boolean };
    expect(xAxis.show).toBe(false);
    expect(yAxis.show).toBe(true);
    const series = option.series as Array<{ barWidth?: number }>;
    expect(series[0].barWidth).toBe(30);
  });

  it('applies title style and align from chartSettings', () => {
    const element = chartElementFor(getChartTypeDef('bar'));
    element.title = 'Custom title';
    element.chartSettings = {
      ...getDefaultChartSettings('bar'),
      showTitle: true,
      titleAlign: 'right',
      titleStyle: {
        color: '#ff0000',
        fontSize: 22,
        fontWeight: 600,
        fontFamily: 'Montserrat',
      },
    };
    const option = buildChartOption(element);
    const title = option.title as {
      left?: string | number;
      textStyle?: {
        color?: string;
        fontSize?: number;
        fontWeight?: number;
        fontFamily?: string;
      };
    };
    expect(title.left).toBe('right');
    expect(title.textStyle?.color).toBe('#ff0000');
    expect(title.textStyle?.fontSize).toBe(22);
    expect(title.textStyle?.fontWeight).toBe(600);
    expect(title.textStyle?.fontFamily).toBe('Montserrat');
  });

  it('keeps pie title centered by default and bar title left', () => {
    const pieTitle = buildChartOption(chartElementFor(getChartTypeDef('pie'))).title as {
      left?: string | number;
    };
    const barTitle = buildChartOption(chartElementFor(getChartTypeDef('bar'))).title as {
      left?: string | number;
    };
    expect(pieTitle.left).toBe('center');
    expect(barTitle.left).toBe(2);
  });

  it('shows visualMap by default for area map', () => {
    const element = chartElementFor(getChartTypeDef('map'));
    const option = buildChartOption(element);
    const visualMap = option.visualMap as { show?: boolean; orient?: string };
    expect(visualMap).toBeTruthy();
    expect(visualMap.show).not.toBe(false);
    expect(visualMap.orient).toBe('horizontal');
  });

  it('area map color scale shows numeric labels on both ends', () => {
    const element = chartElementFor(getChartTypeDef('map'));
    element.data = {
      xAxis: ['California', 'Texas'],
      series: [{ name: 'Value', data: [10, 90] }],
    };
    element.chartSettings = getDefaultChartSettings('map');
    const option = buildChartOption(element);
    const visualMap = option.visualMap as { text?: string[]; min?: number; max?: number };
    expect(visualMap.min).toBe(0);
    expect(visualMap.max).toBe(90);
    expect(visualMap.text).toEqual(['90', '0']);
  });

  it('area map leaves more room below for a horizontal color scale', () => {
    const element = chartElementFor(getChartTypeDef('map'));
    element.chartSettings = {
      ...getDefaultChartSettings('map'),
      showVisualMap: true,
      visualMapOrient: 'horizontal',
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{ bottom?: number; right?: number }>;
    expect(series[0]?.bottom).toBeGreaterThanOrEqual(56);
  });

  it('area map keeps a vertical color scale close to the map', () => {
    const element = chartElementFor(getChartTypeDef('map'));
    element.chartSettings = {
      ...getDefaultChartSettings('map'),
      showVisualMap: true,
      visualMapOrient: 'vertical',
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      layoutCenter?: [string, string];
      layoutSize?: string | number;
      right?: number;
    }>;
    const visualMap = option.visualMap as { right?: number | string };
    // Vertical scale: enlarge + bias the map so aspect-fit side gaps collapse toward the bar.
    expect(series[0]?.layoutCenter).toBeTruthy();
    expect(series[0]?.layoutSize).toBeTruthy();
    const size = series[0]?.layoutSize;
    const sizeNum =
      typeof size === 'number' ? size : Number.parseFloat(String(size).replace('%', ''));
    expect(sizeNum).toBeGreaterThan(100);
    expect(visualMap.right).toBe(0);
  });

  it('area map applies custom visualMap colors', () => {
    const element = chartElementFor(getChartTypeDef('map'));
    element.chartSettings = {
      ...getDefaultChartSettings('map'),
      visualMapMinColor: '#fff0f0',
      visualMapMaxColor: '#cc0000',
    };
    const option = buildChartOption(element);
    const visualMap = option.visualMap as { inRange?: { color?: string[] } };
    expect(visualMap.inRange?.color).toEqual(['#fff0f0', '#cc0000']);
  });

  it('hides visualMap when showVisualMap is false', () => {
    const element = chartElementFor(getChartTypeDef('map'));
    element.chartSettings = { showVisualMap: false };
    const option = buildChartOption(element);
    const visualMap = option.visualMap as { show?: boolean } | undefined;
    expect(visualMap?.show).toBe(false);
  });

  it('disables animation for map charts', () => {
    const element = chartElementFor(getChartTypeDef('map'));
    const option = buildChartOption(element);
    expect(option.animation).toBe(false);
  });

  it('map charts apply fill and border colors to base regions', () => {
    const area = chartElementFor(getChartTypeDef('map'));
    area.chartSettings = {
      ...getDefaultChartSettings('map'),
      mapAreaColor: '#ff0000',
      mapBorderColor: '#00ff00',
    };
    const areaOption = buildChartOption(area);
    const areaSeries = areaOption.series as Array<{
      itemStyle?: { areaColor?: string; borderColor?: string };
    }>;
    expect(areaSeries[0]?.itemStyle?.areaColor).toBe('#ff0000');
    expect(areaSeries[0]?.itemStyle?.borderColor).toBe('#00ff00');

    const scatter = chartElementFor(getChartTypeDef('mapScatter'));
    scatter.chartSettings = {
      ...getDefaultChartSettings('mapScatter'),
      mapAreaColor: '#112233',
      mapBorderColor: '#aabbcc',
    };
    const scatterOption = buildChartOption(scatter);
    const geo = scatterOption.geo as {
      itemStyle?: { areaColor?: string; borderColor?: string };
    };
    expect(geo?.itemStyle?.areaColor).toBe('#112233');
    expect(geo?.itemStyle?.borderColor).toBe('#aabbcc');
  });

  it('mapLines uses edgeTargets as From/To city pairs', () => {
    const element = chartElementFor(getChartTypeDef('mapLines'));
    element.data = {
      xAxis: ['New York', 'Chicago'],
      edgeTargets: ['Los Angeles', 'Miami'],
      series: [{ name: 'To', data: [1, 1] }],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('mapLines'),
      mapLineColor: '#112233',
      lineWidth: 3,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      type?: string;
      lineStyle?: { color?: string; width?: number };
    }>;
    const lines = series.find((entry) => entry.type === 'lines');
    expect(lines?.lineStyle?.color).toBe('#112233');
    expect(lines?.lineStyle?.width).toBe(3);
  });

  it('mapLines skips incomplete or self edges before geocoding', async () => {
    const geocode = await import('./geocodeClient');
    const spy = vi.spyOn(geocode, 'resolveGeoCoordSync').mockImplementation((name) => {
      const trimmed = name.trim();
      if (!trimmed) {
        return null;
      }
      return [1, 2];
    });
    const element = chartElementFor(getChartTypeDef('mapLines'));
    element.data = {
      xAxis: ['New York', '', 'Chicago', 'Miami'],
      edgeTargets: ['Los Angeles', 'Houston', 'Chicago', 'Miami'],
      series: [{ name: 'To', data: [1, 1, 1, 1] }],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      type?: string;
      data?: unknown[];
    }>;
    const lines = series.find((entry) => entry.type === 'lines');
    // New York→LA, Chicago→Chicago skipped (self), empty→Houston skipped, Miami→Miami skipped
    expect(lines?.data).toHaveLength(1);
    spy.mockRestore();
  });

  it('heatmap color scale sits lower with end values and custom colors', () => {
    const element = chartElementFor(getChartTypeDef('heatmap'));
    element.chartSettings = {
      ...getDefaultChartSettings('heatmap'),
      visualMapMinColor: '#fff0f0',
      visualMapMaxColor: '#cc0000',
    };
    const option = buildChartOption(element);
    const visualMap = option.visualMap as {
      show?: boolean;
      orient?: string;
      text?: string[];
      max?: number;
      inRange?: { color?: string[] };
      bottom?: number;
    };
    expect(visualMap.show).not.toBe(false);
    expect(visualMap.orient).toBe('horizontal');
    expect(visualMap.inRange?.color).toEqual(['#fff0f0', '#cc0000']);
    expect(visualMap.text?.[1]).toBe('0');
    expect(visualMap.text?.[0]).toBe(String(visualMap.max));
    const grid = option.grid as { bottom?: number };
    expect(grid.bottom).toBeGreaterThanOrEqual(80);
  });

  it('heatmap hides color scale when showVisualMap is false', () => {
    const element = chartElementFor(getChartTypeDef('heatmap'));
    element.chartSettings = {
      ...getDefaultChartSettings('heatmap'),
      showVisualMap: false,
    };
    const option = buildChartOption(element);
    const visualMap = option.visualMap as { show?: boolean };
    expect(visualMap.show).toBe(false);
  });

  it('calendar heatmap color scale sits lower with end values', () => {
    const element = chartElementFor(getChartTypeDef('calendarHeatmap'));
    element.chartSettings = {
      ...getDefaultChartSettings('calendarHeatmap'),
      visualMapMinColor: '#eeffee',
      visualMapMaxColor: '#00aa00',
    };
    const option = buildChartOption(element);
    const visualMap = option.visualMap as {
      text?: string[];
      inRange?: { color?: string[] };
    };
    expect(visualMap.inRange?.color).toEqual(['#eeffee', '#00aa00']);
    expect(visualMap.text?.[1]).toBe('0');
    const calendar = option.calendar as { bottom?: number };
    expect(calendar.bottom).toBeGreaterThanOrEqual(64);
  });

  it('cartesian heatmap applies axis label styles', () => {
    const element = chartElementFor(getChartTypeDef('heatmap'));
    element.chartSettings = {
      ...getDefaultChartSettings('heatmap'),
      xAxisLabelStyle: { color: '#ff0000', fontSize: 13 },
      yAxisLabelStyle: { color: '#00ff00', fontSize: 12 },
    };
    const option = buildChartOption(element);
    const xAxis = option.xAxis as { axisLabel?: { color?: string; fontSize?: number } };
    const yAxis = option.yAxis as { axisLabel?: { color?: string; fontSize?: number } };
    expect(xAxis.axisLabel?.color).toBe('#ff0000');
    expect(yAxis.axisLabel?.color).toBe('#00ff00');
  });

  it('candlestick applies axis label styles', () => {
    const element = chartElementFor(getChartTypeDef('candlestick'));
    element.chartSettings = {
      ...getDefaultChartSettings('candlestick'),
      xAxisLabelStyle: { color: '#ff0000', fontSize: 13 },
      yAxisLabelStyle: { color: '#00ff00', fontSize: 12 },
    };
    const option = buildChartOption(element);
    const xAxis = option.xAxis as { axisLabel?: { color?: string; fontSize?: number } };
    const yAxis = option.yAxis as { axisLabel?: { color?: string; fontSize?: number } };
    expect(xAxis.axisLabel?.color).toBe('#ff0000');
    expect(yAxis.axisLabel?.color).toBe('#00ff00');
  });

  it('applies legendStyle to legend textStyle', () => {
    const element = chartElementFor(getChartTypeDef('groupedBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('groupedBar'),
      showLegend: true,
      legendStyle: { color: '#ff00aa', fontSize: 14, fontFamily: 'Montserrat' },
    };
    const option = buildChartOption(element);
    const legend = option.legend as {
      textStyle?: { color?: string; fontSize?: number; fontFamily?: string };
    };
    expect(legend.textStyle?.color).toBe('#ff00aa');
    expect(legend.textStyle?.fontSize).toBe(14);
    expect(legend.textStyle?.fontFamily).toBe('Montserrat');
  });

  it('applies legendAlign and legendVerticalAlign to legend and grid', () => {
    const element = chartElementFor(getChartTypeDef('groupedBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('groupedBar'),
      showLegend: true,
      showTitle: false,
      legendAlign: 'right',
      legendVerticalAlign: 'top',
    };
    const option = buildChartOption(element);
    const legend = option.legend as {
      left?: string;
      top?: number;
      bottom?: number;
    };
    const grid = option.grid as { top?: number; bottom?: number };
    expect(legend.left).toBe('right');
    expect(legend.top).toBe(0);
    expect(legend.bottom).toBeUndefined();
    expect(grid.top).toBeGreaterThan(grid.bottom ?? 0);
  });

  it('legend defaults stay bottom-centered', () => {
    const element = chartElementFor(getChartTypeDef('groupedBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('groupedBar'),
      showLegend: true,
    };
    const option = buildChartOption(element);
    const legend = option.legend as {
      left?: string;
      bottom?: number;
      top?: number;
    };
    expect(legend.left).toBe('center');
    expect(legend.bottom).toBe(0);
    expect(legend.top).toBeUndefined();
  });

  it('legend markers are 12px circles on every chart that shows a legend', () => {
    for (const def of chartTypeDefs) {
      const element = chartElementFor(def);
      if (!(element.chartSettings?.showLegend ?? false)) continue;
      element.chartSettings = { ...element.chartSettings, showLegend: true };
      const option = buildChartOption(element);
      const legend = option.legend as
        | { icon?: string; itemWidth?: number; itemHeight?: number; show?: boolean }
        | undefined;
      if (!legend || legend.show === false) continue;
      expect(legend.icon, def.kind).toBe('circle');
      expect(legend.itemWidth, def.kind).toBe(12);
      expect(legend.itemHeight, def.kind).toBe(12);
    }
  });

  it('mapPie applies legendStyle under the map legend', () => {
    const element = chartElementFor(getChartTypeDef('mapPie'));
    element.chartSettings = {
      ...getDefaultChartSettings('mapPie'),
      showLegend: true,
      legendStyle: { color: '#112233', fontSize: 12 },
    };
    const option = buildChartOption(element);
    const legend = option.legend as { textStyle?: { color?: string; fontSize?: number } };
    expect(legend.textStyle?.color).toBe('#112233');
    expect(legend.textStyle?.fontSize).toBe(12);
  });

  it('candlestick uses rising/falling colors from settings', () => {
    const element = chartElementFor(getChartTypeDef('candlestick'));
    element.chartSettings = {
      ...getDefaultChartSettings('candlestick'),
      candlestickRisingColor: '#00aa55',
      candlestickFallingColor: '#cc0033',
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      type?: string;
      itemStyle?: {
        color?: string;
        color0?: string;
        borderColor?: string;
        borderColor0?: string;
      };
    }>;
    const candle = series.find((entry) => entry.type === 'candlestick');
    expect(candle?.itemStyle).toMatchObject({
      color: '#00aa55',
      color0: '#cc0033',
      borderColor: '#00aa55',
      borderColor0: '#cc0033',
    });
  });

  it('candlestick defaults to western rising green / falling red', () => {
    const element = chartElementFor(getChartTypeDef('candlestick'));
    element.chartSettings = getDefaultChartSettings('candlestick');
    const option = buildChartOption(element);
    const series = option.series as Array<{
      type?: string;
      itemStyle?: {
        color?: string;
        color0?: string;
        borderColor?: string;
        borderColor0?: string;
      };
    }>;
    const candle = series.find((entry) => entry.type === 'candlestick');
    expect(candle?.itemStyle).toMatchObject({
      color: '#34a853',
      color0: '#ea4335',
      borderColor: '#34a853',
      borderColor0: '#ea4335',
    });
  });

  it('scatter applies value label and axis label styles without legend', () => {
    const element = chartElementFor(getChartTypeDef('scatter'));
    element.chartSettings = {
      ...getDefaultChartSettings('scatter'),
      showValueLabels: true,
      showLegend: true,
      valueLabelStyle: { color: '#ff0000', fontSize: 14 },
      xAxisLabelStyle: { color: '#00ff00', fontSize: 12 },
      yAxisLabelStyle: { color: '#0000ff', fontSize: 11 },
    };
    const option = buildChartOption(element);
    expect(option.legend).toBeUndefined();
    const series = option.series as Array<{
      type?: string;
      label?: { show?: boolean; color?: string; fontSize?: number };
    }>;
    const scatter = series.find((entry) => entry.type === 'scatter');
    expect(scatter?.label?.show).toBe(true);
    expect(scatter?.label?.color).toBe('#ff0000');
    expect(scatter?.label?.fontSize).toBe(14);
    const xAxis = option.xAxis as { axisLabel?: { color?: string; fontSize?: number } };
    const yAxis = option.yAxis as { axisLabel?: { color?: string; fontSize?: number } };
    expect(xAxis.axisLabel?.color).toBe('#00ff00');
    expect(yAxis.axisLabel?.color).toBe('#0000ff');
  });

  it('basic scatter applies symbolSize from settings', () => {
    const element = chartElementFor(getChartTypeDef('scatter'));
    element.chartSettings = {
      ...getDefaultChartSettings('scatter'),
      symbolSize: 20,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{ type?: string; symbolSize?: number }>;
    const scatter = series.find((entry) => entry.type === 'scatter');
    expect(scatter?.symbolSize).toBe(20);
  });

  it('bubble sizes points by Y value', () => {
    const element = chartElementFor(getChartTypeDef('bubble'));
    element.data = {
      xAxis: ['1', '2', '3'],
      series: [{ name: 'Sales', data: [10, 50, 100] }],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      type?: string;
      symbolSize?: number | ((value: number | number[]) => number);
    }>;
    const bubble = series.find((entry) => entry.type === 'scatter');
    expect(typeof bubble?.symbolSize).toBe('function');
    const sizeOf = bubble?.symbolSize as (value: number | number[]) => number;
    const small = sizeOf([1, 10]);
    const large = sizeOf([3, 100]);
    expect(large).toBeGreaterThan(small);
  });

  it('bubble renders multiple series with legend and distinct colors', () => {
    const element = chartElementFor(getChartTypeDef('bubble'));
    element.data = {
      xAxis: ['1', '2'],
      series: [
        { name: 'Online', data: [20, 40], color: '#ff0000' },
        { name: 'Retail', data: [10, 30], color: '#00ff00' },
      ],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('bubble'),
      showLegend: true,
    };
    const option = buildChartOption(element);
    expect(option.legend).toBeTruthy();
    const series = option.series as Array<{
      type?: string;
      name?: string;
      itemStyle?: { color?: unknown };
    }>;
    const scatters = series.filter((entry) => entry.type === 'scatter');
    expect(scatters).toHaveLength(2);
    expect(scatters[0]?.name).toBe('Online');
    expect(scatters[1]?.name).toBe('Retail');
    expect(scatters[0]?.itemStyle?.color).toBe('#ff0000');
    expect(scatters[1]?.itemStyle?.color).toBe('#00ff00');
  });

  it('relationship charts apply row and edge colors from edge-list data', () => {
    for (const kind of ['graph', 'circularGraph', 'sankey', 'verticalSankey'] as const) {
      const element = chartElementFor(getChartTypeDef(kind));
      element.data = {
        xAxis: ['Alice', 'Alice', 'Bob'],
        edgeTargets: ['Bob', 'Carol', 'Carol'],
        rowColors: ['#ff0000', null, '#aaaaaa'],
        series: [
          {
            name: 'value',
            data: [5, 3, 4],
            pointColors: [null, '#abcdef', null],
          },
        ],
      };
      const option = buildChartOption(element);
      const series = option.series as Array<{
        type?: string;
        data?: Array<{ name?: string; itemStyle?: { color?: unknown } }>;
        links?: Array<{
          source?: string;
          target?: string;
          lineStyle?: { color?: unknown };
        }>;
      }>;
      const main = series[0];
      const byName = new Map((main?.data ?? []).map((node) => [node.name, node.itemStyle?.color]));
      expect(byName.get('Alice')).toBe('#ff0000');
      // Later source-row color wins when the same node appears again as source.
      expect(byName.get('Bob')).toBe('#aaaaaa');
      const coloredLink = (main?.links ?? []).find(
        (link) => link.source === 'Alice' && link.target === 'Carol',
      );
      expect(coloredLink?.lineStyle?.color).toBe('#abcdef');
    }
  });

  it('graph edges inherit source node color when no cell color is set', () => {
    for (const kind of ['graph', 'circularGraph'] as const) {
      const element = chartElementFor(getChartTypeDef(kind));
      element.palette = ['#111111', '#222222', '#333333'];
      element.data = {
        xAxis: ['Alice', 'Bob'],
        edgeTargets: ['Bob', 'Carol'],
        series: [{ name: 'value', data: [1, 1] }],
      };
      const option = buildChartOption(element);
      const series = option.series as Array<{
        data?: Array<{ name?: string; itemStyle?: { color?: unknown } }>;
        links?: Array<{
          source?: string;
          target?: string;
          lineStyle?: { color?: unknown };
        }>;
      }>;
      const main = series[0];
      const byName = new Map((main?.data ?? []).map((node) => [node.name, node.itemStyle?.color]));
      const aliceBob = (main?.links ?? []).find(
        (link) => link.source === 'Alice' && link.target === 'Bob',
      );
      const bobCarol = (main?.links ?? []).find(
        (link) => link.source === 'Bob' && link.target === 'Carol',
      );
      expect(aliceBob?.lineStyle?.color).toBe(byName.get('Alice'));
      expect(bobCarol?.lineStyle?.color).toBe(byName.get('Bob'));
    }
  });

  it('basic relationship uses static precomputed layout', () => {
    const element = chartElementFor(getChartTypeDef('graph'));
    const option = buildChartOption(element);
    const series = option.series as Array<{
      layout?: string;
      force?: unknown;
      data?: Array<{ name?: string; x?: number; y?: number }>;
    }>;
    expect(option.animation).toBe(false);
    expect(series[0]?.layout).toBe('none');
    expect(series[0]?.force).toBeUndefined();
    const points = series[0]?.data ?? [];
    expect(points.length).toBeGreaterThan(0);
    for (const point of points) {
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
    }
  });

  it('circular relationship groups same-colored nodes into contiguous arcs', () => {
    const element = chartElementFor(getChartTypeDef('circularGraph'));
    element.palette = ['#aa0000', '#00aa00', '#0000aa'];
    element.data = {
      xAxis: ['A', 'B', 'C', 'D', 'E', 'F'],
      edgeTargets: ['B', 'C', 'D', 'E', 'F', 'A'],
      series: [{ name: 'value', data: [1, 1, 1, 1, 1, 1] }],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      data?: Array<{ name?: string; itemStyle?: { color?: unknown } }>;
    }>;
    const colors = (series[0]?.data ?? []).map((node) => String(node.itemStyle?.color));
    // Same colors must form contiguous blocks around the ring.
    const runs: string[] = [];
    for (const color of colors) {
      if (runs[runs.length - 1] !== color) {
        runs.push(color);
      }
    }
    expect(new Set(colors).size).toBe(runs.length);
  });

  it('mapScatter applies series and point colors', async () => {
    const geocode = await import('./geocodeClient');
    const spy = vi.spyOn(geocode, 'resolveGeoCoordSync').mockImplementation((name) => {
      if (name.trim() === 'New York') {
        return [-74, 40];
      }
      if (name.trim() === 'Chicago') {
        return [-87, 41];
      }
      return null;
    });
    const element = chartElementFor(getChartTypeDef('mapScatter'));
    element.data = {
      xAxis: ['New York', 'Chicago'],
      series: [
        {
          name: 'Orders',
          data: [100, 80],
          color: '#112233',
          pointColors: [null, '#ff00aa'],
        },
      ],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      type?: string;
      itemStyle?: { color?: unknown };
      data?: Array<{ itemStyle?: { color?: unknown } }>;
    }>;
    const scatter = series.find((entry) => entry.type === 'scatter');
    expect(scatter?.itemStyle?.color).toBe('#112233');
    expect(scatter?.data?.[1]?.itemStyle?.color).toBe('#ff00aa');
    spy.mockRestore();
  });

  it('mapPie applies series column colors to pie slices', async () => {
    const geocode = await import('./geocodeClient');
    const spy = vi.spyOn(geocode, 'resolveGeoCoordSync').mockReturnValue([-74, 40]);
    const element = chartElementFor(getChartTypeDef('mapPie'));
    element.data = {
      xAxis: ['New York'],
      series: [
        { name: 'Online', data: [45], color: '#ff0000' },
        { name: 'Retail', data: [30], color: '#00ff00' },
      ],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      type?: string;
      data?: Array<{ name?: string; itemStyle?: { color?: unknown } }>;
    }>;
    const pie = series.find((entry) => entry.type === 'pie');
    expect(pie?.data?.[0]?.itemStyle?.color).toBe('#ff0000');
    expect(pie?.data?.[1]?.itemStyle?.color).toBe('#00ff00');
    spy.mockRestore();
  });

  it('mapPie exposes showLegend and sits the legend below the map', () => {
    expect(getDefaultChartSettings('mapPie').showLegend).toBe(true);
    expect(settingsFieldsFor('mapPie').map((f) => f.key)).toContain('showLegend');

    const element = chartElementFor(getChartTypeDef('mapPie'));
    element.chartSettings = { ...getDefaultChartSettings('mapPie'), showLegend: true };
    const withLegend = buildChartOption(element);
    const geoWith = withLegend.geo as { bottom?: number };
    const legend = withLegend.legend as { bottom?: number } | undefined;
    expect(legend).toBeTruthy();
    expect(typeof geoWith.bottom).toBe('number');
    expect(geoWith.bottom!).toBeGreaterThan(20);

    element.chartSettings = { ...getDefaultChartSettings('mapPie'), showLegend: false };
    const withoutLegend = buildChartOption(element);
    expect(withoutLegend.legend).toBeUndefined();
    const geoWithout = withoutLegend.geo as { bottom?: number };
    expect(geoWithout.bottom!).toBeLessThan(geoWith.bottom!);
  });

  it('basic bar defaults: value labels on, y axis off, grid off, no legend', () => {
    const element = chartElementFor(getChartTypeDef('bar'));
    const option = buildChartOption(element);
    expect(option.legend).toBeUndefined();
    expect((option.xAxis as { show?: boolean }).show).toBe(true);
    expect((option.yAxis as { show?: boolean }).show).toBe(false);
    const series = option.series as Array<{ label?: { show?: boolean } }>;
    expect(series[0]?.label?.show).toBe(true);
    expect((option.yAxis as { splitLine?: { show?: boolean } }).splitLine?.show).toBe(false);
  });

  it('applies grid line color and width for bar/line/scatter/candlestick', () => {
    for (const kind of ['bar', 'line', 'scatter', 'candlestick'] as const) {
      const element = chartElementFor(getChartTypeDef(kind));
      element.chartSettings = {
        ...getDefaultChartSettings(kind),
        showGridLines: true,
        gridLineColor: '#ff00aa',
        gridLineWidth: 3,
      };
      const option = buildChartOption(element);
      const axes = [option.xAxis, option.yAxis].flatMap((axis) =>
        Array.isArray(axis) ? axis : axis ? [axis] : [],
      ) as Array<{ splitLine?: { show?: boolean; lineStyle?: { color?: string; width?: number } } }>;
      const gridAxis = axes.find((axis) => axis.splitLine?.show);
      expect(gridAxis?.splitLine?.lineStyle?.color).toBe('#ff00aa');
      expect(gridAxis?.splitLine?.lineStyle?.width).toBe(3);
    }
  });

  it('horizontal bar defaults: x off y on', () => {
    const element = chartElementFor(getChartTypeDef('horizontalBar'));
    const option = buildChartOption(element);
    expect((option.xAxis as { show?: boolean }).show).toBe(false);
    expect((option.yAxis as { show?: boolean }).show).toBe(true);
  });

  it('applies custom value label color and bar head radius', () => {
    const element = chartElementFor(getChartTypeDef('bar'));
    element.chartSettings = {
      ...getDefaultChartSettings('bar'),
      valueLabelStyle: { color: '#ff0000', fontSize: 14 },
      barBorderRadius: 10,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      label?: { color?: string; fontSize?: number };
      itemStyle?: { borderRadius?: number | number[] };
    }>;
    expect(series[0]?.label?.color).toBe('#ff0000');
    expect(series[0]?.label?.fontSize).toBe(14);
    expect(series[0]?.itemStyle?.borderRadius).toEqual([10, 10, 2, 2]);
  });

  it('applies custom bar bottom radius on non-stacked bars', () => {
    const vertical = chartElementFor(getChartTypeDef('bar'));
    vertical.chartSettings = {
      ...getDefaultChartSettings('bar'),
      barBorderRadius: 10,
      barBottomRadius: 4,
    };
    const verticalSeries = buildChartOption(vertical).series as Array<{
      itemStyle?: { borderRadius?: number | number[] };
    }>;
    expect(verticalSeries[0]?.itemStyle?.borderRadius).toEqual([10, 10, 4, 4]);

    const horizontal = chartElementFor(getChartTypeDef('horizontalBar'));
    horizontal.chartSettings = {
      ...getDefaultChartSettings('horizontalBar'),
      barBorderRadius: 8,
      barBottomRadius: 3,
    };
    const horizontalSeries = buildChartOption(horizontal).series as Array<{
      itemStyle?: { borderRadius?: number | number[] };
    }>;
    expect(horizontalSeries[0]?.itemStyle?.borderRadius).toEqual([3, 8, 8, 3]);
  });

  it('stacked bars ignore bar bottom radius', () => {
    const element = chartElementFor(getChartTypeDef('stackedBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('stackedBar'),
      barBorderRadius: 10,
      barBottomRadius: 6,
    };
    const series = buildChartOption(element).series as Array<{
      itemStyle?: { borderRadius?: number | number[] };
    }>;
    expect(series[series.length - 1]?.itemStyle?.borderRadius).toEqual([10, 10, 0, 0]);
  });

  it('stacked bars apply bar head radius only on the top segment', () => {
    const element = chartElementFor(getChartTypeDef('stackedBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('stackedBar'),
      barBorderRadius: 10,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      itemStyle?: { borderRadius?: number | number[] };
    }>;
    expect(series.length).toBeGreaterThan(1);
    for (let i = 0; i < series.length - 1; i++) {
      expect(series[i]?.itemStyle?.borderRadius).toBe(0);
    }
    expect(series[series.length - 1]?.itemStyle?.borderRadius).toEqual([10, 10, 0, 0]);
  });

  it('stacked horizontal bars apply bar head radius on the outer tip', () => {
    const element = chartElementFor(getChartTypeDef('stackedHorizontalBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('stackedHorizontalBar'),
      barBorderRadius: 8,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      itemStyle?: { borderRadius?: number | number[] };
    }>;
    expect(series.length).toBeGreaterThan(1);
    for (let i = 0; i < series.length - 1; i++) {
      expect(series[i]?.itemStyle?.borderRadius).toBe(0);
    }
    expect(series[series.length - 1]?.itemStyle?.borderRadius).toEqual([0, 8, 8, 0]);
  });

  it('bar/line/scatter apply value label prefix and unit', () => {
    for (const kind of ['bar', 'line', 'scatter'] as const) {
      const element = chartElementFor(getChartTypeDef(kind));
      element.chartSettings = {
        ...getDefaultChartSettings(kind),
        showValueLabels: true,
        valueLabelPrefix: '$',
        valueLabelUnit: 'k',
      };
      const option = buildChartOption(element);
      const series = option.series as Array<{
        type?: string;
        label?: { formatter?: string | ((params: { value?: number | number[] }) => string) };
      }>;
      const target =
        kind === 'scatter'
          ? series.find((entry) => entry.type === 'scatter')
          : series[0];
      const formatter = target?.label?.formatter;
      expect(formatter).toBeTruthy();
      if (typeof formatter === 'string') {
        expect(formatter).toBe('${c}k');
      } else if (typeof formatter === 'function') {
        expect(formatter({ value: [1, 120] })).toBe('$120k');
      }
    }
  });

  it('percent stacked bar keeps percent sign between value and unit', () => {
    const element = chartElementFor(getChartTypeDef('percentStackedBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('percentStackedBar'),
      showValueLabels: true,
      valueLabelPrefix: '~',
      valueLabelUnit: 'pts',
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{ label?: { formatter?: string } }>;
    expect(series[0]?.label?.formatter).toBe('~{c}%pts');
  });

  it('grouped bar renders selected series as lines', () => {
    const element = chartElementFor(getChartTypeDef('groupedBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('groupedBar'),
      lineSeriesIndexes: [1],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{ type?: string; name?: string }>;
    expect(series[0]?.type).toBe('bar');
    expect(series[1]?.type).toBe('line');
  });

  it('line chart respects showLinePoints and axis defaults', () => {
    const element = chartElementFor(getChartTypeDef('line'));
    element.chartSettings = getDefaultChartSettings('line');
    const option = buildChartOption(element);
    expect((option.yAxis as { show?: boolean }).show).toBe(false);
    expect((option.yAxis as { splitLine?: { show?: boolean } }).splitLine?.show).toBe(false);
    const series = option.series as Array<{ showSymbol?: boolean }>;
    expect(series[0]?.showSymbol).toBe(true);

    element.chartSettings = { ...getDefaultChartSettings('line'), showLinePoints: false };
    const off = buildChartOption(element);
    const offSeries = off.series as Array<{ showSymbol?: boolean }>;
    expect(offSeries[0]?.showSymbol).toBe(false);
  });

  it('lineEndArrowRotate follows screen tangent for rising data', () => {
    const points = [42, 58, 64, 73, 81, 96].map((value) => ({ value, color: null }));
    const rotate = lineEndArrowRotate(points, {
      categoryCount: 6,
      plotWidth: 360,
      plotHeight: 200,
      valueSpan: 54,
      smooth: true,
    });
    expect(rotate).toBeLessThan(0);
    expect(rotate).toBeGreaterThan(-90);
  });

  it('lineEndArrowRotate uses shared y span for flatter multi-line series', () => {
    const revenue = [42, 58, 64, 73, 81, 96].map((value) => ({ value, color: null }));
    const profit = [18, 24, 27, 33, 38, 45].map((value) => ({ value, color: null }));
    const layout = {
      categoryCount: 6,
      plotWidth: 360,
      plotHeight: 200,
      valueSpan: 78,
      smooth: true,
    };
    const revenueRotate = lineEndArrowRotate(revenue, layout);
    const profitRotate = lineEndArrowRotate(profit, layout);
    expect(profitRotate).toBeLessThan(revenueRotate);
  });

  it('line chart end arrow uses symbol callbacks on last point', () => {
    const element = chartElementFor(getChartTypeDef('line'));
    element.chartSettings = {
      ...getDefaultChartSettings('line'),
      showLineEndArrow: true,
      showLinePoints: true,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      showSymbol?: boolean;
      symbol?: unknown;
      symbolRotate?: unknown;
      symbolOffset?: unknown;
      lineStyle?: { cap?: string };
      markLine?: unknown;
    }>;
    expect(series[0]?.showSymbol).toBe(true);
    expect(typeof series[0]?.symbol).toBe('function');
    expect(typeof series[0]?.symbolRotate).toBe('function');
    expect(typeof series[0]?.symbolOffset).toBe('function');
    expect(series[0]?.lineStyle?.cap).toBe('butt');
    expect(series[0]?.markLine).toBeUndefined();
    const symbol = series[0]?.symbol as (value: number, params: { dataIndex: number }) => string;
    const rotate = series[0]?.symbolRotate as (
      value: number,
      params: { dataIndex: number },
    ) => number;
    expect(symbol(96, { dataIndex: 5 })).toBe('arrow');
    expect(symbol(42, { dataIndex: 0 })).toBe('circle');
    expect(rotate(96, { dataIndex: 5 })).toBeLessThan(0);
    expect(rotate(96, { dataIndex: 5 })).toBeGreaterThan(-90);

    element.chartSettings = {
      ...getDefaultChartSettings('line'),
      showLineEndArrow: true,
      showLinePoints: false,
    };
    const pointsOff = buildChartOption(element);
    const pointsOffSeries = pointsOff.series as Array<{
      symbolSize?: (value: number, params: { dataIndex: number }) => number | [number, number];
    }>;
    const size = pointsOffSeries[0]?.symbolSize as (
      value: number,
      params: { dataIndex: number },
    ) => number | [number, number];
    expect(size(42, { dataIndex: 0 })).toBe(0);
    expect(size(96, { dataIndex: 5 })).toEqual([
      expect.any(Number),
      expect.any(Number),
    ]);
    const [w, h] = size(96, { dataIndex: 5 }) as [number, number];
    expect(w).toBeGreaterThan(0);
    expect(h).toBeGreaterThan(0);
  });

  it('line chart dashed sets lineStyle type', () => {
    const solid = chartElementFor(getChartTypeDef('line'));
    solid.chartSettings = { ...getDefaultChartSettings('line'), lineDashed: false };
    const solidSeries = buildChartOption(solid).series as Array<{
      lineStyle?: { type?: string };
    }>;
    expect(solidSeries[0]?.lineStyle?.type).toBeUndefined();

    const dashed = chartElementFor(getChartTypeDef('line'));
    dashed.chartSettings = { ...getDefaultChartSettings('line'), lineDashed: true };
    const dashedSeries = buildChartOption(dashed).series as Array<{
      lineStyle?: { type?: string };
    }>;
    expect(dashedSeries[0]?.lineStyle?.type).toBe('dashed');
  });

  it('area chart ignores showLineEndArrow', () => {
    const element = chartElementFor(getChartTypeDef('area'));
    element.chartSettings = {
      ...getDefaultChartSettings('area'),
      showLineEndArrow: true,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{ markLine?: unknown }>;
    expect(series[0]?.markLine).toBeUndefined();
  });

  it('radar shows value labels when showValueLabels is on', () => {
    const element = chartElementFor(getChartTypeDef('radar'));
    element.chartSettings = {
      ...getDefaultChartSettings('radar'),
      showValueLabels: true,
      valueLabelStyle: { color: '#112233', fontSize: 14, fontFamily: 'Georgia' },
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      label?: { show?: boolean; color?: string; fontSize?: number; fontFamily?: string };
    }>;
    expect(series[0]?.label?.show).toBe(true);
    expect(series[0]?.label?.color).toBe('#112233');
    expect(series[0]?.label?.fontSize).toBe(14);
    expect(series[0]?.label?.fontFamily).toBe('Georgia');

    element.chartSettings = {
      ...getDefaultChartSettings('radar'),
      showValueLabels: false,
    };
    const off = buildChartOption(element);
    const offSeries = off.series as Array<{ label?: { show?: boolean } }>;
    expect(offSeries[0]?.label?.show).toBe(false);
  });

  it('diverging bar shows numeric values when value labels are on', () => {
    const element = chartElementFor(getChartTypeDef('divergingBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('divergingBar'),
      showValueLabels: true,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      name?: string;
      label?: { show?: boolean; formatter?: string };
      data?: Array<{ value: number; label?: { position?: string } }>;
    }>;
    const valueSeries = series.find((entry) => entry.name !== '__divergingCategories');
    const nameSeries = series.find((entry) => entry.name === '__divergingCategories');
    expect(nameSeries?.label?.formatter).toBe('{b}');
    expect(valueSeries?.label?.show).toBe(true);
    expect(valueSeries?.label?.formatter).toBe('{c}');
    const sample = valueSeries?.data ?? [];
    for (const point of sample) {
      expect(point.label?.position).toBe(point.value < 0 ? 'left' : 'right');
    }
    const nameSample = nameSeries?.data ?? [];
    for (const point of nameSample) {
      expect(point.label?.position).toBe(point.value < 0 ? 'right' : 'left');
    }

    element.chartSettings = {
      ...getDefaultChartSettings('divergingBar'),
      showValueLabels: false,
    };
    const off = buildChartOption(element);
    const offSeries = off.series as Array<{
      name?: string;
      label?: { show?: boolean };
    }>;
    const offValues = offSeries.find((entry) => entry.name !== '__divergingCategories');
    expect(offValues?.label?.show).toBe(false);
  });

  it('scales bar width, axis label, grid line, and legend with frame size', () => {
    const def = getChartTypeDef('groupedBar');
    const base = chartElementFor(def);
    base.chartSettings = {
      ...getDefaultChartSettings('groupedBar'),
      showTitle: false,
      showLegend: true,
      showXAxis: true,
      showYAxis: true,
      showGridLines: true,
      barWidth: 18,
    };
    const baseOption = buildChartOption(base);
    const baseSeries = baseOption.series as Array<{ barWidth?: number }>;
    const baseXAxis = baseOption.xAxis as { axisLabel?: { fontSize?: number }; axisLine?: { lineStyle?: { width?: number } } };
    const baseSplit = (baseOption.yAxis as { splitLine?: { lineStyle?: { width?: number } } }).splitLine;
    const baseLegend = baseOption.legend as { textStyle?: { fontSize?: number }; itemWidth?: number };

    const large = { ...base, width: 840, height: 560 };
    const largeOption = buildChartOption(large);
    const largeSeries = largeOption.series as Array<{ barWidth?: number }>;
    const largeXAxis = largeOption.xAxis as { axisLabel?: { fontSize?: number }; axisLine?: { lineStyle?: { width?: number } } };
    const largeSplit = (largeOption.yAxis as { splitLine?: { lineStyle?: { width?: number } } }).splitLine;
    const largeLegend = largeOption.legend as { textStyle?: { fontSize?: number }; itemWidth?: number };

    expect(resolveChartVisualScale(840, 560)).toBe(2);
    expect(largeSeries[0].barWidth).toBe((baseSeries[0].barWidth ?? 0) * 2);
    expect(largeXAxis.axisLabel?.fontSize).toBe((baseXAxis.axisLabel?.fontSize ?? 0) * 2);
    expect(largeSplit?.lineStyle?.width).toBe((baseSplit?.lineStyle?.width ?? 0) * 2);
    expect(largeLegend.textStyle?.fontSize).toBe((baseLegend.textStyle?.fontSize ?? 0) * 2);
    expect(largeLegend.itemWidth).toBe((baseLegend.itemWidth ?? 0) * 2);
  });

  it('does not apply frame visual scale in compact mode', () => {
    const element = chartElementFor(getChartTypeDef('bar'));
    element.width = 840;
    element.height = 560;
    element.chartSettings = {
      ...getDefaultChartSettings('bar'),
      barWidth: 18,
      showXAxis: true,
    };
    const option = buildChartOption(element, true);
    const series = option.series as Array<{ barWidth?: number }>;
    const xAxis = option.xAxis as { axisLabel?: { fontSize?: number } };
    // compact keeps style barWidth and compact fonts; frame 2× must not double them
    expect(series[0].barWidth).toBe(18);
    expect(xAxis.axisLabel?.fontSize).toBe(9);
  });
});

describe('series gradient colors', () => {
  const gradient = 'linear-gradient(180deg, #ff0000 0%, #0000ff 100%)';

  function withSeriesGradient(kind: ChartElement['chartType']): ChartElement {
    const def = getChartTypeDef(kind);
    if (!def) {
      throw new Error(`missing def ${kind}`);
    }
    const element = chartElementFor(def);
    element.data = {
      ...element.data,
      series: element.data.series.map((entry, index) =>
        index === 0 ? { ...entry, color: gradient } : entry,
      ),
    };
    return element;
  }

  it.each(['bar', 'line', 'area', 'pie'] as const)(
    'builds %s options with a series gradient without throwing',
    (kind) => {
      const option = buildChartOption(withSeriesGradient(kind));
      expect(option.series).toBeTruthy();
      const series = option.series as Array<{
        itemStyle?: { color?: unknown };
        lineStyle?: { color?: unknown };
        areaStyle?: { color?: unknown };
        data?: unknown;
      }>;
      const first = series[0];
      expect(first).toBeTruthy();
      const paint =
        first.itemStyle?.color ??
        first.lineStyle?.color ??
        first.areaStyle?.color;
      if (kind === 'pie') {
        // Pie uses palette / point colors on data items; series color is still accepted upstream.
        expect(option).toBeTruthy();
        return;
      }
      expect(paint).toMatchObject({ type: 'linear' });
    },
  );

  it('converts point-level gradient overrides in toSeriesData path', () => {
    const element = withSeriesGradient('bar');
    element.data.series[0] = {
      ...element.data.series[0]!,
      color: undefined,
      pointColors: [gradient, null],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      data: Array<number | { itemStyle?: { color?: { type?: string } } }>;
    }>;
    const firstPoint = series[0]?.data[0];
    expect(typeof firstPoint).toBe('object');
    if (typeof firstPoint === 'object' && firstPoint) {
      expect(firstPoint.itemStyle?.color).toMatchObject({ type: 'linear' });
    }
  });

  it('line chart markPoints render pin markPoint and keep pointColors off data items', () => {
    const element = chartElementFor(getChartTypeDef('line'));
    element.data.series[0] = {
      name: 'Growth',
      data: [10, 20, 30],
      color: '#34a853',
      pointColors: [null, '#ea4335', null],
      markPoints: [false, true, false],
    };
    element.data.xAxis = ['A', 'B', 'C'];
    const option = buildChartOption(element);
    const series = option.series as Array<{
      data: Array<number | { value?: number; itemStyle?: unknown }>;
      markPoint?: {
        data?: Array<{
          coord?: [string, number];
          value?: number;
          itemStyle?: { color?: string };
        }>;
      };
    }>;
    expect(series[0]?.data[1]).toBe(20);
    expect(series[0]?.markPoint?.data).toHaveLength(1);
    expect(series[0]?.markPoint?.data?.[0]).toMatchObject({
      coord: ['B', 20],
      value: 20,
      itemStyle: { color: '#ea4335' },
    });
  });

  it('line chart inherits series color for unmarked-color markPoints', () => {
    const element = chartElementFor(getChartTypeDef('line'));
    element.data.series[0] = {
      name: 'Growth',
      data: [10, 20],
      color: '#34a853',
      markPoints: [true, false],
    };
    element.data.xAxis = ['A', 'B'];
    const option = buildChartOption(element);
    const series = option.series as Array<{
      markPoint?: { data?: Array<{ itemStyle?: { color?: string } }> };
    }>;
    expect(series[0]?.markPoint?.data?.[0]?.itemStyle?.color).toBe('#34a853');
  });

  it('line chart migrates legacy pointColors into markPoints when flags absent', () => {
    const element = chartElementFor(getChartTypeDef('area'));
    element.data.series[0] = {
      name: 'Visits',
      data: [10, 20],
      pointColors: ['#4285f4', null],
    };
    element.data.xAxis = ['A', 'B'];
    const option = buildChartOption(element);
    const series = option.series as Array<{
      data: unknown[];
      markPoint?: { data?: unknown[] };
    }>;
    expect(series[0]?.data[0]).toBe(10);
    expect(series[0]?.markPoint?.data).toHaveLength(1);
  });

  it('pads grid when line markPoints are present so pins are not clipped', () => {
    const plain = chartElementFor(getChartTypeDef('line'));
    const marked = chartElementFor(getChartTypeDef('line'));
    marked.data.series[0] = {
      ...marked.data.series[0]!,
      markPoints: marked.data.series[0]!.data.map((_, index) => index === 0),
    };
    const plainGrid = buildChartOption(plain).grid as {
      top: number;
      left: number;
      right: number;
    };
    const markedGrid = buildChartOption(marked).grid as {
      top: number;
      left: number;
      right: number;
    };
    expect(markedGrid.top).toBeGreaterThan(plainGrid.top);
    expect(markedGrid.left).toBeGreaterThan(plainGrid.left);
    expect(markedGrid.right).toBeGreaterThan(plainGrid.right);
  });
});

describe('gauge option', () => {
  type GaugeSeries = {
    startAngle?: number;
    endAngle?: number;
    progress?: { width?: number };
    axisLine?: { lineStyle?: { width?: number } };
    axisTick?: { show?: boolean };
    splitLine?: { show?: boolean };
    axisLabel?: { show?: boolean };
    title?: { show?: boolean };
    detail?: {
      show?: boolean;
      color?: string;
      fontSize?: number;
      fontFamily?: string;
      formatter?: string;
    };
    itemStyle?: { color?: string };
  };

  function gaugeSeries(element: ChartElement): GaugeSeries {
    const option = buildChartOption(element);
    const series = option.series as GaugeSeries[];
    return series[0]!;
  }

  it('defaults to startAngle 180 and fixed endAngle 0', () => {
    const series = gaugeSeries(chartElementFor(getChartTypeDef('gauge')));
    expect(series.startAngle).toBe(180);
    expect(series.endAngle).toBe(0);
  });

  it('applies startAngle from settings', () => {
    const element = chartElementFor(getChartTypeDef('gauge'));
    element.chartSettings = {
      ...getDefaultChartSettings('gauge'),
      startAngle: 210,
    };
    const series = gaugeSeries(element);
    expect(series.startAngle).toBe(210);
    expect(series.endAngle).toBe(0);
  });

  it('toggles ticks via showGaugeTicks', () => {
    const on = chartElementFor(getChartTypeDef('gauge'));
    on.chartSettings = { ...getDefaultChartSettings('gauge'), showGaugeTicks: true };
    const onSeries = gaugeSeries(on);
    expect(onSeries.axisTick?.show).toBe(true);
    expect(onSeries.splitLine?.show).toBe(true);
    expect(onSeries.axisLabel?.show).toBe(true);

    const off = chartElementFor(getChartTypeDef('gauge'));
    off.chartSettings = { ...getDefaultChartSettings('gauge'), showGaugeTicks: false };
    const offSeries = gaugeSeries(off);
    expect(offSeries.axisTick?.show).toBe(false);
    expect(offSeries.splitLine?.show).toBe(false);
    expect(offSeries.axisLabel?.show).toBe(false);
  });

  it('toggles category name via showCategoryName', () => {
    const on = chartElementFor(getChartTypeDef('gauge'));
    on.chartSettings = { ...getDefaultChartSettings('gauge'), showCategoryName: true };
    expect(gaugeSeries(on).title?.show).toBe(true);

    const off = chartElementFor(getChartTypeDef('gauge'));
    off.chartSettings = { ...getDefaultChartSettings('gauge'), showCategoryName: false };
    expect(gaugeSeries(off).title?.show).toBe(false);
  });

  it('detail respects showValueLabels and valueLabelStyle', () => {
    const element = chartElementFor(getChartTypeDef('gauge'));
    element.chartSettings = {
      ...getDefaultChartSettings('gauge'),
      showValueLabels: true,
      valueLabelStyle: { color: '#112233', fontSize: 18, fontFamily: 'Georgia' },
    };
    const series = gaugeSeries(element);
    expect(series.detail?.show).not.toBe(false);
    expect(series.detail?.color).toBe('#112233');
    expect(series.detail?.fontSize).toBe(18);
    expect(series.detail?.fontFamily).toBe('Georgia');
    expect(series.detail?.formatter).toBe('{value}%');

    element.chartSettings = {
      ...getDefaultChartSettings('gauge'),
      showValueLabels: false,
    };
    expect(gaugeSeries(element).detail?.show).toBe(false);
  });

  it('uses row color for the gauge item', () => {
    const element = chartElementFor(getChartTypeDef('gauge'));
    element.data = {
      ...element.data,
      rowColors: ['#ff5500'],
    };
    const series = gaugeSeries(element);
    expect(series.itemStyle?.color).toBe('#ff5500');
  });

  it('applies gaugeLineWidth to progress and axis line', () => {
    const element = chartElementFor(getChartTypeDef('gauge'));
    element.chartSettings = {
      ...getDefaultChartSettings('gauge'),
      gaugeLineWidth: 24,
    };
    const series = gaugeSeries(element);
    expect(series.progress?.width).toBe(24);
    expect(series.axisLine?.lineStyle?.width).toBe(24);
  });
});

describe('gaugeRing option', () => {
  type GaugeRingSeries = {
    startAngle?: number;
    endAngle?: number;
    progress?: { width?: number };
    axisLine?: { lineStyle?: { width?: number } };
    axisTick?: { show?: boolean };
    splitLine?: { show?: boolean };
    axisLabel?: { show?: boolean };
    data?: Array<{
      title?: { show?: boolean };
      detail?: {
        show?: boolean;
        color?: string;
        fontSize?: number;
        fontFamily?: string;
      };
      itemStyle?: { color?: string };
    }>;
  };

  function ringSeries(element: ChartElement): GaugeRingSeries {
    const option = buildChartOption(element);
    const series = option.series as GaugeRingSeries[];
    return series[0]!;
  }

  it('always uses a full ring (360 → 0) with ticks off by default', () => {
    const element = chartElementFor(getChartTypeDef('gaugeRing'));
    const series = ringSeries(element);
    expect(series.startAngle).toBe(360);
    expect(series.endAngle).toBe(0);
    expect(series.axisTick?.show).toBe(false);
    expect(series.splitLine?.show).toBe(false);
    expect(series.axisLabel?.show).toBe(false);

    element.chartSettings = {
      ...getDefaultChartSettings('gaugeRing'),
      startAngle: 210,
    };
    const ignored = ringSeries(element);
    expect(ignored.startAngle).toBe(360);
    expect(ignored.endAngle).toBe(0);
  });

  it('ships three sports sample rows', () => {
    const element = chartElementFor(getChartTypeDef('gaugeRing'));
    expect(element.data.xAxis).toEqual(['Running', 'Cycling', 'Swimming']);
    expect(element.data.series[0]?.data).toEqual([86, 72, 64]);
    expect(ringSeries(element).data).toHaveLength(3);
  });

  it('applies ticks, category name, and value labels from settings', () => {
    const element = chartElementFor(getChartTypeDef('gaugeRing'));
    element.chartSettings = {
      ...getDefaultChartSettings('gaugeRing'),
      showGaugeTicks: true,
      showCategoryName: false,
      showValueLabels: true,
      valueLabelStyle: { color: '#112233', fontSize: 16, fontFamily: 'Georgia' },
    };
    const series = ringSeries(element);
    expect(series.axisTick?.show).toBe(true);
    expect(series.splitLine?.show).toBe(true);
    expect(series.axisLabel?.show).toBe(true);
    expect(series.data?.[0]?.title?.show).toBe(false);
    expect(series.data?.[0]?.detail?.show).not.toBe(false);
    expect(series.data?.[0]?.detail?.color).toBe('#112233');
    expect(series.data?.[0]?.detail?.fontSize).toBe(16);
    expect(series.data?.[0]?.detail?.fontFamily).toBe('Georgia');

    element.chartSettings = {
      ...getDefaultChartSettings('gaugeRing'),
      showValueLabels: false,
    };
    expect(ringSeries(element).data?.[0]?.detail?.show).toBe(false);
  });

  it('uses row colors for ring items', () => {
    const element = chartElementFor(getChartTypeDef('gaugeRing'));
    element.data = {
      xAxis: ['Health', 'Speed'],
      series: [{ name: 'Score', data: [72, 88] }],
      rowColors: ['#ff5500', '#00aa88'],
    };
    const series = ringSeries(element);
    expect(series.data?.[0]?.itemStyle?.color).toBe('#ff5500');
    expect(series.data?.[1]?.itemStyle?.color).toBe('#00aa88');
  });

  it('applies gaugeLineWidth to progress and axis line', () => {
    const element = chartElementFor(getChartTypeDef('gaugeRing'));
    element.chartSettings = {
      ...getDefaultChartSettings('gaugeRing'),
      gaugeLineWidth: 28,
    };
    const series = ringSeries(element);
    expect(series.progress?.width).toBe(28);
    expect(series.axisLine?.lineStyle?.width).toBe(28);
  });
});

describe('progressBar option', () => {
  type ProgressSeries = {
    type?: string;
    barWidth?: number;
    showBackground?: boolean;
    label?: {
      show?: boolean;
      color?: string;
      fontSize?: number;
      fontFamily?: string;
      formatter?: string;
    };
    data?: Array<{ value: number; itemStyle?: { color?: string } }>;
  };

  function progressSeries(element: ChartElement): ProgressSeries {
    const option = buildChartOption(element);
    const series = option.series as ProgressSeries[];
    return series[0]!;
  }

  it('defaults to one sample row as a horizontal background bar', () => {
    const element = chartElementFor(getChartTypeDef('progressBar'));
    expect(element.data.xAxis).toEqual(['Completion']);
    expect(element.data.series[0]?.name).toBe('Percent');
    expect(element.data.series[0]?.data).toEqual([72]);
    const series = progressSeries(element);
    expect(series.type).toBe('bar');
    expect(series.showBackground).toBe(true);
    expect(series.barWidth).toBe(16);
    expect(series.data).toHaveLength(1);
    expect(series.label?.formatter).toBe('{c}%');
  });

  it('supports multiple rows, value style, and row colors without category labels', () => {
    const element = chartElementFor(getChartTypeDef('progressBar'));
    element.data = {
      xAxis: ['Running', 'Cycling'],
      series: [{ name: 'Percent', data: [86, 72] }],
      rowColors: ['#ff5500', '#00aa88'],
    };
    element.chartSettings = {
      ...getDefaultChartSettings('progressBar'),
      barWidth: 22,
      showValueLabels: true,
      valueLabelStyle: { color: '#112233', fontSize: 14, fontFamily: 'Georgia' },
    };
    const option = buildChartOption(element);
    const yAxis = option.yAxis as { show?: boolean };
    expect(yAxis.show).toBe(false);
    const series = progressSeries(element);
    expect(series.barWidth).toBe(22);
    expect(series.label?.show).toBe(true);
    expect(series.label?.color).toBe('#112233');
    expect(series.label?.fontSize).toBe(14);
    expect(series.label?.fontFamily).toBe('Georgia');
    expect(series.data?.[0]?.itemStyle?.color).toBe('#ff5500');
    expect(series.data?.[1]?.itemStyle?.color).toBe('#00aa88');
  });
});

describe('waterfall option', () => {
  const expenseLabels = ['Total', 'Rent', 'Utilities', 'Transportation', 'Meals', 'Other'];
  const expenseValues = [2900, 1200, 300, 200, 900, 300];

  it('computes left-position placeholder like the ECharts example', () => {
    const display = prepareWaterfallDisplay(expenseLabels, expenseValues, 'left');
    expect(display.labels[0]).toBe('Total');
    expect(display.placeholder).toEqual([0, 1700, 1400, 1200, 300, 0]);
    expect(display.values).toEqual(expenseValues);
  });

  it('computes right-position build-up placeholder', () => {
    const display = prepareWaterfallDisplay(expenseLabels, expenseValues, 'right');
    expect(display.labels.at(-1)).toBe('Total');
    expect(display.labels[0]).toBe('Rent');
    expect(display.placeholder).toEqual([0, 1200, 1500, 1700, 2600, 0]);
    expect(display.values.at(-1)).toBe(2900);
  });

  it('recognizes 合计 as Total', () => {
    const display = prepareWaterfallDisplay(
      ['房租', '合计', '餐饮'],
      [100, 250, 150],
      'left',
    );
    expect(display.labels[0]).toBe('合计');
    expect(display.values[0]).toBe(250);
    expect(display.placeholder).toEqual([0, 150, 0]);
  });

  it('builds stacked placeholder + value series', () => {
    const element = chartElementFor(getChartTypeDef('waterfall'));
    element.chartSettings = {
      ...getDefaultChartSettings('waterfall'),
      showValueLabels: true,
      waterfallTotalPosition: 'left',
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      name?: string;
      stack?: string;
      itemStyle?: { color?: string; borderColor?: string };
      label?: { show?: boolean; position?: string };
      data?: unknown[];
    }>;
    expect(series).toHaveLength(2);
    expect(series[0]?.name).toBe('Placeholder');
    expect(series[0]?.stack).toBe('Total');
    expect(series[0]?.itemStyle?.color).toBe('transparent');
    expect(series[1]?.stack).toBe('Total');
    expect(series[1]?.label?.show).toBe(true);
    expect(series[1]?.label?.position).toBe('top');
    expect((series[1]?.label as { color?: string } | undefined)?.color).not.toBe('#fff');
    expect(series[0]?.data).toEqual([0, 1700, 1400, 1200, 300, 0]);
  });

  it('horizontalWaterfall swaps category onto yAxis', () => {
    const element = chartElementFor(getChartTypeDef('horizontalWaterfall'));
    const option = buildChartOption(element);
    const yAxis = option.yAxis as { type?: string; data?: string[] };
    const xAxis = option.xAxis as { type?: string };
    expect(yAxis.type).toBe('category');
    expect(xAxis.type).toBe('value');
    expect(yAxis.data?.[0]).toBe('Total');
  });

  it('horizontalWaterfall keeps value labels inside bars', () => {
    const element = chartElementFor(getChartTypeDef('horizontalWaterfall'));
    element.chartSettings = {
      ...getDefaultChartSettings('horizontalWaterfall'),
      showValueLabels: true,
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      name?: string;
      label?: { show?: boolean; position?: string; color?: string };
    }>;
    const values = series.find((entry) => entry.name !== 'Placeholder');
    expect(values?.label?.show).toBe(true);
    expect(values?.label?.position).toBe('inside');
    expect(values?.label?.color).toBe('#fff');
  });
});

describe('pictorialBar option', () => {
  it('applies yAxisLabelStyle and valueLabelStyle', () => {
    const element = chartElementFor(getChartTypeDef('pictorialBar'));
    element.chartSettings = {
      ...getDefaultChartSettings('pictorialBar'),
      showYAxis: true,
      showValueLabels: true,
      yAxisLabelStyle: { color: '#00aa55', fontSize: 13, fontFamily: 'Georgia' },
      valueLabelStyle: { color: '#112233', fontSize: 14, fontFamily: 'Georgia' },
    };
    const option = buildChartOption(element);
    const yAxis = option.yAxis as {
      axisLabel?: { color?: string; fontSize?: number; fontFamily?: string };
    };
    expect(yAxis.axisLabel?.color).toBe('#00aa55');
    expect(yAxis.axisLabel?.fontSize).toBe(13);
    expect(yAxis.axisLabel?.fontFamily).toBe('Georgia');
    const series = (option.series as Array<{
      label?: { show?: boolean; color?: string; fontSize?: number; fontFamily?: string };
    }>)[0]!;
    expect(series.label?.show).toBe(true);
    expect(series.label?.color).toBe('#112233');
    expect(series.label?.fontSize).toBe(14);
    expect(series.label?.fontFamily).toBe('Georgia');
  });
});

describe('palette slot stability', () => {
  // ECharts only advances its palette cursor for series/items that have no
  // explicit color, so overriding one used to shift every later one down a
  // slot: coloring series 0 black repainted series 1 with palette[0].
  type ColoredSeries = {
    itemStyle?: { color?: unknown };
    lineStyle?: { color?: unknown };
    data?: Array<number | { itemStyle?: { color?: unknown } }>;
  };

  const itemColorAt = (series: ColoredSeries, index: number) => {
    const item = series.data?.[index];
    return typeof item === 'object' ? item.itemStyle?.color : undefined;
  };

  it('keeps the untouched series on its own palette slot for grouped bars', () => {
    const element = chartElementFor(getChartTypeDef('groupedBar'));
    element.palette = ['#ff0000', '#ffcc00'];
    element.data.series = [
      { name: 'Revenue', data: [1, 2], color: '#000000' },
      { name: 'Profit', data: [3, 4] },
    ];
    element.data.xAxis = ['Jan', 'Feb'];

    const series = buildChartOption(element).series as ColoredSeries[];

    expect(series[0]?.itemStyle?.color).toBe('#000000');
    expect(series[1]?.itemStyle?.color).toBe('#ffcc00');
  });

  it('keeps the untouched series on its own palette slot for lines', () => {
    const element = chartElementFor(getChartTypeDef('multiLine'));
    element.palette = ['#ff0000', '#ffcc00'];
    element.data.series = [
      { name: 'Revenue', data: [1, 2], color: '#000000' },
      { name: 'Profit', data: [3, 4] },
    ];
    element.data.xAxis = ['Jan', 'Feb'];

    const series = buildChartOption(element).series as ColoredSeries[];

    expect(series[1]?.itemStyle?.color).toBe('#ffcc00');
    expect(series[1]?.lineStyle?.color).toBe('#ffcc00');
  });

  it('keeps untouched slices on their own palette slots for pies', () => {
    const element = chartElementFor(getChartTypeDef('pie'));
    element.palette = ['#ff0000', '#ffcc00', '#00aa55'];
    element.data = {
      xAxis: ['A', 'B', 'C'],
      series: [{ name: 'Share', data: [1, 2, 3] }],
      rowColors: ['#000000', null, null],
    };

    const pie = (buildChartOption(element).series as ColoredSeries[])[0]!;

    expect(itemColorAt(pie, 0)).toBe('#000000');
    expect(itemColorAt(pie, 1)).toBe('#ffcc00');
    expect(itemColorAt(pie, 2)).toBe('#00aa55');
  });

  it('keeps untouched categories on their own palette slots for category bars', () => {
    const element = chartElementFor(getChartTypeDef('categoryBar'));
    element.palette = ['#ff0000', '#ffcc00', '#00aa55'];
    element.data = {
      xAxis: ['A', 'B', 'C'],
      series: [{ name: 'Share', data: [1, 2, 3] }],
      rowColors: ['#000000', null, null],
    };

    const bar = (buildChartOption(element).series as ColoredSeries[])[0]!;

    expect(itemColorAt(bar, 0)).toBe('#000000');
    expect(itemColorAt(bar, 1)).toBe('#ffcc00');
    expect(itemColorAt(bar, 2)).toBe('#00aa55');
  });

  it('keeps the untouched radar series on its own palette slot', () => {
    const element = chartElementFor(getChartTypeDef('radar'));
    element.palette = ['#ff0000', '#ffcc00'];
    element.data = {
      xAxis: ['A', 'B', 'C'],
      series: [
        { name: 'Revenue', data: [1, 2, 3], color: '#000000' },
        { name: 'Profit', data: [3, 2, 1] },
      ],
    };

    const radar = (buildChartOption(element).series as ColoredSeries[])[0]!;

    expect(itemColorAt(radar, 0)).toBe('#000000');
    expect(itemColorAt(radar, 1)).toBe('#ffcc00');
  });
});

describe('resolveChartVisualScale', () => {
  it('is 1 at the default chart frame', () => {
    expect(resolveChartVisualScale(420, 280)).toBe(1);
  });

  it('uses geometric mean of width/height ratios', () => {
    expect(resolveChartVisualScale(840, 280)).toBeCloseTo(Math.SQRT2, 3);
  });
});
