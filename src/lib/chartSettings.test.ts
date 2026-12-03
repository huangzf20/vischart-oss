/**
 * Chart settings defaults, migrate, and registry coverage.
 * @author Mike
 */
import { describe, expect, it } from 'vitest';
import type { ChartElement } from './canvasModel';
import {
  getDefaultChartSettings,
  migrateChartSettings,
  resolveChartSettings,
  settingsFieldsFor,
  switchChartSettings,
} from './chartSettings';
import { CHART_KINDS, getChartGroup } from './chartTypes';

describe('chartSettings bar defaults', () => {
  it('basic bar defaults', () => {
    const s = getDefaultChartSettings('bar');
    expect(s.showValueLabels).toBe(true);
    expect(s.showXAxis).toBe(true);
    expect(s.showYAxis).toBe(false);
    expect(s.showGridLines).toBe(false);
    expect(s.barBorderRadius).toBe(6);
    expect(s.barBottomRadius).toBe(2);
    expect(s.showLegend).toBe(false);
    expect(s.stacked).toBe(false);
  });

  it('horizontal bar defaults', () => {
    const s = getDefaultChartSettings('horizontalBar');
    expect(s.showValueLabels).toBe(true);
    expect(s.showXAxis).toBe(false);
    expect(s.showYAxis).toBe(true);
    expect(s.showGridLines).toBe(false);
    expect(s.showLegend).toBe(false);
    expect(s.stacked).toBe(false);
  });

  it('migrate forces bar legend/stack off', () => {
    const s = migrateChartSettings('bar', {
      showLegend: true,
      stacked: true,
      showValueLabels: false,
    });
    expect(s.showLegend).toBe(false);
    expect(s.stacked).toBe(false);
  });

  it('resolveChartSettings uses chartSettings when present', () => {
    const chart = {
      chartType: 'bar',
      chartSettings: getDefaultChartSettings('bar'),
    } as ChartElement;
    expect(resolveChartSettings(chart).showYAxis).toBe(false);
  });
});

describe('chartSettings registry', () => {
  it.each(CHART_KINDS)('defines defaults and fields for %s', (kind) => {
    const defaults = getDefaultChartSettings(kind);
    expect(defaults).toBeTruthy();
    const fields = settingsFieldsFor(kind);
    expect(fields.some((f) => f.placement === 'inspector')).toBe(true);
  });

  it('puts Show title → Title → font → Weight | align at the end of inspector fields for every kind', () => {
    for (const kind of CHART_KINDS) {
      const inspector = settingsFieldsFor(kind).filter((f) => f.placement === 'inspector');
      const showTitleIndex = inspector.findIndex((f) => f.key === 'showTitle');
      if (showTitleIndex < 0) {
        continue;
      }
      expect(inspector[showTitleIndex + 1]?.key).toBe('title');
      expect(inspector[showTitleIndex + 2]?.key).toBe('titleStyle');
      expect(inspector[showTitleIndex + 3]?.key).toBe('titleWeight');
      expect(inspector[showTitleIndex + 3]?.row).toBe('titleWeightAlign');
      expect(inspector[showTitleIndex + 4]?.key).toBe('titleAlign');
      expect(inspector[showTitleIndex + 4]?.row).toBe('titleWeightAlign');
      expect(showTitleIndex + 5).toBe(inspector.length);
      expect(inspector.some((f) => f.key === 'backgroundColor')).toBe(false);
    }
  });

  it('defaults title align: cartesian left, pie/map center', () => {
    expect(getDefaultChartSettings('bar').titleAlign).toBe('left');
    expect(getDefaultChartSettings('line').titleAlign).toBe('left');
    expect(getDefaultChartSettings('heatmap').titleAlign).toBe('left');
    expect(getDefaultChartSettings('pie').titleAlign).toBe('center');
    expect(getDefaultChartSettings('map').titleAlign).toBe('center');
    expect(getDefaultChartSettings('gauge').titleAlign).toBe('center');
    expect(getDefaultChartSettings('calendarHeatmap').titleAlign).toBe('center');
  });

  it('defaults title style to previous hardcoded look', () => {
    const style = getDefaultChartSettings('bar').titleStyle;
    expect(style?.color).toBe('#182231');
    expect(style?.fontWeight).toBe(800);
  });

  it('basic/horizontal bar have no legend or stacked fields', () => {
    for (const kind of ['bar', 'horizontalBar'] as const) {
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).not.toContain('showLegend');
      expect(keys).not.toContain('legendAlign');
      expect(keys).not.toContain('legendVerticalAlign');
      expect(keys).not.toContain('legendStyle');
      expect(keys).not.toContain('stacked');
    }
  });

  it('grouped bar shows legend by default', () => {
    expect(getDefaultChartSettings('groupedBar').showLegend).toBe(true);
    expect(getDefaultChartSettings('groupedHorizontalBar').showLegend).toBe(true);
  });

  it('kinds with Show legend expose legendStyle under the toggle', () => {
    for (const kind of [
      'groupedBar',
      'line',
      'multiLine',
      'pie',
      'bubble',
      'mapPie',
      'radar',
      'funnel',
      'pyramid',
    ] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.legendStyle).toBeTruthy();
      expect(s.legendAlign).toBe('center');
      expect(s.legendVerticalAlign).toBe('bottom');
      const fields = settingsFieldsFor(kind);
      const keys = fields.map((f) => f.key);
      expect(keys).toContain('legendAlign');
      expect(keys).toContain('legendVerticalAlign');
      expect(keys).toContain('legendStyle');
      expect(keys.indexOf('legendAlign')).toBe(keys.indexOf('showLegend') + 1);
      expect(keys.indexOf('legendVerticalAlign')).toBe(keys.indexOf('legendAlign') + 1);
      expect(keys.indexOf('legendStyle')).toBe(keys.indexOf('legendVerticalAlign') + 1);
      const legendStyle = fields.find((f) => f.key === 'legendStyle');
      expect(legendStyle).toMatchObject({
        control: 'textStyle',
        visibleWhen: { key: 'showLegend', equals: true },
      });
    }
  });

  it('horizontal bars show Y axis and hide X axis by default', () => {
    for (const kind of [
      'horizontalBar',
      'categoryHorizontalBar',
      'groupedHorizontalBar',
      'stackedHorizontalBar',
      'percentStackedHorizontalBar',
      'divergingBar',
      'horizontalWaterfall',
    ] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showXAxis).toBe(false);
      expect(s.showYAxis).toBe(true);
    }
  });

  it('waterfall defaults and Total position field', () => {
    for (const kind of ['waterfall', 'horizontalWaterfall'] as const) {
      const defaults = getDefaultChartSettings(kind);
      expect(defaults.waterfallTotalPosition).toBe('left');
      expect(defaults.showLegend).toBe(false);
      expect(defaults.showValueLabels).toBe(true);
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('waterfallTotalPosition');
      expect(keys).toContain('barWidth');
      expect(keys).not.toContain('barBorderRadius');
      expect(keys).not.toContain('showLegend');
      expect(keys).not.toContain('legendStyle');
    }
    expect(getDefaultChartSettings('waterfall').showYAxis).toBe(false);
  });

  it('preserves waterfallTotalPosition when switching waterfall orientations', () => {
    const previous = {
      ...getDefaultChartSettings('waterfall'),
      waterfallTotalPosition: 'right' as const,
    };
    const next = switchChartSettings('waterfall', 'horizontalWaterfall', previous);
    expect(next.waterfallTotalPosition).toBe('right');
  });

  it('vertical multi-series bars hide Y axis and show value labels by default', () => {
    for (const kind of [
      'categoryBar',
      'groupedBar',
      'stackedBar',
      'percentStackedBar',
    ] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showYAxis).toBe(false);
      expect(s.showValueLabels).toBe(true);
    }
  });

  it('all bar charts hide grid lines by default', () => {
    for (const kind of CHART_KINDS) {
      if (getChartGroup(kind) !== 'bar') {
        continue;
      }
      expect(getDefaultChartSettings(kind).showGridLines).toBe(false);
    }
  });

  it('bar/line/scatter/candlestick expose grid line color and width under Show grid lines', () => {
    for (const kind of ['bar', 'line', 'scatter', 'candlestick'] as const) {
      const defaults = getDefaultChartSettings(kind);
      expect(defaults.gridLineColor).toBe('#edf1f7');
      expect(defaults.gridLineWidth).toBe(1);
      const fields = settingsFieldsFor(kind);
      const color = fields.find((f) => f.key === 'gridLineColor');
      const width = fields.find((f) => f.key === 'gridLineWidth');
      expect(color?.control).toBe('color');
      expect(color?.row).toBe('gridLineStyle');
      expect(color?.visibleWhen).toEqual({ key: 'showGridLines', equals: true });
      expect(width?.control).toBe('number');
      expect(width?.row).toBe('gridLineStyle');
      expect(width?.visibleWhen).toEqual({ key: 'showGridLines', equals: true });
      expect(fields.indexOf(color!)).toBe(fields.findIndex((f) => f.key === 'showGridLines') + 1);
      expect(fields.indexOf(width!)).toBe(fields.findIndex((f) => f.key === 'showGridLines') + 2);
    }
  });

  it('diverging/pictorial omit grid line style fields', () => {
    for (const kind of ['divergingBar', 'pictorialBar'] as const) {
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).not.toContain('gridLineColor');
      expect(keys).not.toContain('gridLineWidth');
    }
  });

  it('stacked bars expose bar head radius field', () => {
    for (const kind of [
      'stackedBar',
      'stackedHorizontalBar',
      'percentStackedBar',
      'percentStackedHorizontalBar',
    ] as const) {
      expect(settingsFieldsFor(kind).some((f) => f.key === 'barBorderRadius')).toBe(true);
      expect(settingsFieldsFor(kind).some((f) => f.key === 'barWidth')).toBe(true);
      expect(settingsFieldsFor(kind).some((f) => f.key === 'barBottomRadius')).toBe(false);
    }
  });

  it('non-stacked bars put head/bottom radius in one row under bar width', () => {
    for (const kind of ['bar', 'horizontalBar', 'groupedBar', 'categoryBar'] as const) {
      const fields = settingsFieldsFor(kind);
      const keys = fields.map((f) => f.key);
      expect(keys).toContain('barBottomRadius');
      expect(keys.indexOf('barWidth')).toBeLessThan(keys.indexOf('barBorderRadius'));
      expect(keys.indexOf('barBorderRadius')).toBeLessThan(keys.indexOf('barBottomRadius'));
      const head = fields.find((f) => f.key === 'barBorderRadius');
      const bottom = fields.find((f) => f.key === 'barBottomRadius');
      expect(head?.row).toBe('barRadius');
      expect(bottom?.row).toBe('barRadius');
    }
  });

  it('diverging bar omits Y axis and grid line toggles', () => {
    const keys = settingsFieldsFor('divergingBar').map((f) => f.key);
    expect(keys).not.toContain('showYAxis');
    expect(keys).not.toContain('showGridLines');
    expect(keys).not.toContain('showLegend');
    expect(keys).not.toContain('legendStyle');
  });

  it('pictorial bar omits legend, grid, axis line, and bar chrome', () => {
    const keys = settingsFieldsFor('pictorialBar').map((f) => f.key);
    expect(keys).not.toContain('showLegend');
    expect(keys).not.toContain('legendStyle');
    expect(keys).not.toContain('showGridLines');
    expect(keys).not.toContain('showAxisLine');
    expect(keys).not.toContain('showXAxis');
    expect(keys).not.toContain('xAxisLabelStyle');
    expect(keys).not.toContain('barWidth');
    expect(keys).not.toContain('barBorderRadius');
    expect(keys).not.toContain('barBottomRadius');
  });

  it('diverging bar exposes left/right colors in modal settings', () => {
    const fields = settingsFieldsFor('divergingBar');
    const left = fields.find((f) => f.key === 'divergingLeftColor');
    const right = fields.find((f) => f.key === 'divergingRightColor');
    expect(left?.placement).toBe('modal');
    expect(right?.placement).toBe('modal');
    const defaults = getDefaultChartSettings('divergingBar');
    expect(defaults.divergingLeftColor).toBe('#ea4335');
    expect(defaults.divergingRightColor).toBe('#4285f4');
  });

  it('grouped bar exposes line series multi-select in modal', () => {
    const field = settingsFieldsFor('groupedBar').find((f) => f.key === 'lineSeriesIndexes');
    expect(field?.placement).toBe('modal');
    expect(field?.control).toBe('seriesMultiSelect');
    expect(getDefaultChartSettings('groupedBar').lineSeriesIndexes).toEqual([]);
  });

  it('line charts hide Y axis and grid by default and expose text + point settings', () => {
    for (const kind of ['line', 'multiLine', 'area', 'stackedArea'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showYAxis).toBe(false);
      expect(s.showGridLines).toBe(false);
      expect(s.showLinePoints).toBe(true);
      expect(s.valueLabelStyle).toBeTruthy();
      expect(s.xAxisLabelStyle).toBeTruthy();
      expect(s.yAxisLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('valueLabelStyle');
      expect(keys).toContain('xAxisLabelStyle');
      expect(keys).toContain('yAxisLabelStyle');
      expect(keys).toContain('showLinePoints');
    }
  });

  it('line and multiLine expose end arrow toggle under Show legend', () => {
    expect(getDefaultChartSettings('line').showLineEndArrow).toBe(false);
    expect(getDefaultChartSettings('multiLine').showLineEndArrow).toBe(false);
    for (const kind of ['line', 'multiLine'] as const) {
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('showLineEndArrow');
      expect(keys.indexOf('showLineEndArrow')).toBe(keys.indexOf('legendStyle') + 1);
    }
    expect(settingsFieldsFor('area').map((f) => f.key)).not.toContain('showLineEndArrow');
    expect(settingsFieldsFor('stackedArea').map((f) => f.key)).not.toContain('showLineEndArrow');
  });

  it('line and multiLine expose dashed toggle under Show end arrow', () => {
    expect(getDefaultChartSettings('line').lineDashed).toBe(false);
    expect(getDefaultChartSettings('multiLine').lineDashed).toBe(false);
    for (const kind of ['line', 'multiLine'] as const) {
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('lineDashed');
      expect(keys.indexOf('lineDashed')).toBe(keys.indexOf('showLineEndArrow') + 1);
    }
    expect(settingsFieldsFor('area').map((f) => f.key)).not.toContain('lineDashed');
    expect(settingsFieldsFor('stackedArea').map((f) => f.key)).not.toContain('lineDashed');
  });

  it('line and multiLine show value labels by default', () => {
    expect(getDefaultChartSettings('line').showValueLabels).toBe(true);
    expect(getDefaultChartSettings('multiLine').showValueLabels).toBe(true);
  });

  it('pie family exposes borderRadius with kind defaults', () => {
    expect(getDefaultChartSettings('pie').borderRadius).toBe(4);
    for (const kind of ['donut', 'halfDonut', 'rose'] as const) {
      expect(getDefaultChartSettings(kind).borderRadius).toBe(8);
      expect(settingsFieldsFor(kind).map((f) => f.key)).toContain('borderRadius');
    }
    expect(settingsFieldsFor('pie').map((f) => f.key)).toContain('borderRadius');
    expect(settingsFieldsFor('funnel').map((f) => f.key)).not.toContain('borderRadius');
  });

  it('pie family exposes padAngle (default 0)', () => {
    for (const kind of ['pie', 'donut', 'halfDonut', 'rose'] as const) {
      expect(getDefaultChartSettings(kind).padAngle).toBe(0);
      expect(settingsFieldsFor(kind).map((f) => f.key)).toContain('padAngle');
    }
    expect(settingsFieldsFor('funnel').map((f) => f.key)).not.toContain('padAngle');
  });

  it('pie family exposes value label text style when value labels are on', () => {
    for (const kind of ['pie', 'donut', 'halfDonut', 'rose'] as const) {
      expect(getDefaultChartSettings(kind).valueLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('valueLabelStyle');
      expect(keys.indexOf('valueLabelStyle')).toBe(keys.indexOf('showValueLabels') + 1);
    }
  });

  it('map charts expose fill and border colors', () => {
    for (const kind of ['map', 'mapLines', 'mapScatter', 'mapPie'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.mapAreaColor).toBe('#e8eef8');
      expect(s.mapBorderColor).toBe('#9aadc8');
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('mapAreaColor');
      expect(keys).toContain('mapBorderColor');
    }
  });

  it('area map keeps visualMap color defaults but edits them in Data Colors, not Chart Settings', () => {
    const s = getDefaultChartSettings('map');
    expect(s.visualMapMinColor).toBe('#eef3fd');
    expect(s.visualMapMaxColor).toBe('#4285f4');
    const fields = settingsFieldsFor('map');
    const keys = fields.map((f) => f.key);
    expect(keys).toContain('showVisualMap');
    expect(keys).toContain('visualMapOrient');
    expect(keys).not.toContain('visualMapMinColor');
    expect(keys).not.toContain('visualMapMaxColor');
    expect(settingsFieldsFor('mapLines').map((f) => f.key)).not.toContain('visualMapMinColor');
  });

  it('map charts expose mapScope in the edit-data modal', () => {
    for (const kind of ['map', 'mapLines', 'mapScatter', 'mapPie'] as const) {
      const modalKeys = settingsFieldsFor(kind)
        .filter((f) => f.placement === 'modal')
        .map((f) => f.key);
      expect(modalKeys).toContain('mapScope');
      expect(modalKeys.indexOf('mapScope')).toBe(0);
    }
  });

  it('mapLines exposes line width and color settings', () => {
    const s = getDefaultChartSettings('mapLines');
    expect(s.lineWidth).toBeTruthy();
    expect(s.mapLineColor).toBeTruthy();
    const keys = settingsFieldsFor('mapLines').map((f) => f.key);
    expect(keys).toContain('lineWidth');
    expect(keys).toContain('mapLineColor');
    expect(keys).not.toContain('labelSeriesIndex');
    expect(keys).not.toContain('valueSeriesIndex');
  });

  it('heatmap family keeps scale color defaults but edits them in Data Colors, not Chart Settings', () => {
    for (const kind of ['heatmap', 'calendarHeatmap', 'verticalCalendarHeatmap'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showLegend).toBe(false);
      expect(s.showVisualMap).toBe(true);
      expect(s.visualMapOrient).toBe('horizontal');
      expect(s.visualMapMinColor).toBeTruthy();
      expect(s.visualMapMaxColor).toBeTruthy();
      const fields = settingsFieldsFor(kind);
      const keys = fields.map((f) => f.key);
      expect(keys).not.toContain('showLegend');
      expect(keys).not.toContain('showGridLines');
      expect(keys).not.toContain('showAxisLine');
      expect(keys).toContain('showVisualMap');
      expect(keys).toContain('visualMapOrient');
      expect(keys).not.toContain('visualMapMinColor');
      expect(keys).not.toContain('visualMapMaxColor');
    }
    for (const kind of ['heatmap'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.xAxisLabelStyle).toBeTruthy();
      expect(s.yAxisLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('showXAxis');
      expect(keys).toContain('showYAxis');
      expect(keys).toContain('xAxisLabelStyle');
      expect(keys).toContain('yAxisLabelStyle');
    }
  });

  it('scatter family has no legend and exposes value/axis text styles', () => {
    for (const kind of ['scatter', 'scatterLinear', 'scatterExponential', 'scatterPolynomial'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showLegend).toBe(false);
      expect(s.showValueLabels).toBe(false);
      expect(s.showXAxis).toBe(true);
      expect(s.showYAxis).toBe(true);
      expect(s.valueLabelStyle).toBeTruthy();
      expect(s.xAxisLabelStyle).toBeTruthy();
      expect(s.yAxisLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).not.toContain('showLegend');
      expect(keys).toContain('showValueLabels');
      expect(keys).toContain('valueLabelStyle');
      expect(keys).toContain('xAxisLabelStyle');
      expect(keys).toContain('yAxisLabelStyle');
    }
  });

  it('basic scatter exposes symbolSize instead of lineWidth', () => {
    const s = getDefaultChartSettings('scatter');
    expect(s.symbolSize).toBe(12);
    const fields = settingsFieldsFor('scatter');
    const keys = fields.map((f) => f.key);
    expect(keys).toContain('symbolSize');
    expect(keys).not.toContain('lineWidth');
    expect(fields.find((f) => f.key === 'symbolSize')?.label).toBe('Symbol Size');
  });

  it('scatter fit variants keep lineWidth for the trend line', () => {
    for (const kind of ['scatterLinear', 'scatterExponential', 'scatterPolynomial'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.lineWidth).toBe(3);
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('lineWidth');
      expect(keys).not.toContain('symbolSize');
    }
  });

  it('bar/line/scatter groups expose value label prefix and unit text fields in one row', () => {
    const kinds = CHART_KINDS.filter((kind) => {
      const group = getChartGroup(kind);
      return group === 'bar' || group === 'line' || group === 'scatter';
    });
    expect(kinds.length).toBeGreaterThan(0);
    for (const kind of kinds) {
      const fields = settingsFieldsFor(kind);
      const prefix = fields.find((f) => f.key === 'valueLabelPrefix');
      const unit = fields.find((f) => f.key === 'valueLabelUnit');
      expect(prefix?.control).toBe('text');
      expect(prefix?.label).toBe('Value Prefix');
      expect(prefix?.row).toBe('valueLabelAffix');
      expect(prefix?.visibleWhen).toEqual({ key: 'showValueLabels', equals: true });
      expect(unit?.control).toBe('text');
      expect(unit?.label).toBe('Unit');
      expect(unit?.row).toBe('valueLabelAffix');
      expect(unit?.visibleWhen).toEqual({ key: 'showValueLabels', equals: true });
      expect(fields.indexOf(prefix!)).toBe(fields.indexOf(fields.find((f) => f.key === 'valueLabelStyle')!) + 1);
      expect(fields.indexOf(unit!)).toBe(fields.indexOf(prefix!) + 1);
    }
    expect(settingsFieldsFor('pie').map((f) => f.key)).not.toContain('valueLabelPrefix');
    expect(settingsFieldsFor('pie').map((f) => f.key)).not.toContain('valueLabelUnit');
  });

  it('candlestick hides legend/value labels and exposes axis text styles', () => {
    const s = getDefaultChartSettings('candlestick');
    expect(s.xAxisLabelStyle).toBeTruthy();
    expect(s.yAxisLabelStyle).toBeTruthy();
    const keys = settingsFieldsFor('candlestick').map((f) => f.key);
    expect(keys).not.toContain('showLegend');
    expect(keys).not.toContain('showValueLabels');
    expect(keys).toContain('xAxisLabelStyle');
    expect(keys).toContain('yAxisLabelStyle');
  });

  it('candlestick exposes rising/falling colors in inspector on one row', () => {
    const s = getDefaultChartSettings('candlestick');
    expect(s.candlestickRisingColor).toBe('#34a853');
    expect(s.candlestickFallingColor).toBe('#ea4335');
    const fields = settingsFieldsFor('candlestick');
    const keys = fields.map((f) => f.key);
    const rising = fields.find((f) => f.key === 'candlestickRisingColor');
    const falling = fields.find((f) => f.key === 'candlestickFallingColor');
    expect(rising).toMatchObject({
      control: 'color',
      placement: 'inspector',
      row: 'candlestickColors',
      label: 'Rising',
    });
    expect(falling).toMatchObject({
      control: 'color',
      placement: 'inspector',
      row: 'candlestickColors',
      label: 'Falling',
    });
    expect(keys.indexOf('candlestickFallingColor')).toBeLessThan(keys.indexOf('showXAxis'));
  });

  it('bubble enables legend for multi-series control', () => {
    const s = getDefaultChartSettings('bubble');
    expect(s.showLegend).toBe(true);
    expect(s.legendStyle).toBeTruthy();
    const keys = settingsFieldsFor('bubble').map((f) => f.key);
    expect(keys).toContain('showLegend');
    expect(keys).toContain('legendStyle');
    expect(keys).not.toContain('lineWidth');
  });

  it('relationship charts default value labels on and hide legend', () => {
    for (const kind of ['graph', 'circularGraph', 'sankey', 'verticalSankey'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showValueLabels).toBe(true);
      expect(s.showLegend).toBe(false);
      expect(s.valueLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('showValueLabels');
      expect(keys).toContain('valueLabelStyle');
      expect(keys.indexOf('valueLabelStyle')).toBe(keys.indexOf('showValueLabels') + 1);
      expect(keys).not.toContain('showLegend');
    }
  });

  it('tree charts expose value label font settings like bars', () => {
    for (const kind of [
      'treeLR',
      'treeRL',
      'treeTB',
      'treeBT',
      'radialTree',
      'treemap',
    ] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showValueLabels).toBe(true);
      expect(s.showLegend).toBe(false);
      expect(s.valueLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('showValueLabels');
      expect(keys).toContain('valueLabelStyle');
      expect(keys.indexOf('valueLabelStyle')).toBe(keys.indexOf('showValueLabels') + 1);
    }
  });

  it('radar exposes value label font settings', () => {
    const s = getDefaultChartSettings('radar');
    expect(s.valueLabelStyle).toBeTruthy();
    const keys = settingsFieldsFor('radar').map((f) => f.key);
    expect(keys).toContain('showValueLabels');
    expect(keys).toContain('valueLabelStyle');
    expect(keys.indexOf('valueLabelStyle')).toBe(keys.indexOf('showValueLabels') + 1);
  });

  it('funnel exposes value label font settings', () => {
    const s = getDefaultChartSettings('funnel');
    expect(s.valueLabelStyle).toBeTruthy();
    const keys = settingsFieldsFor('funnel').map((f) => f.key);
    expect(keys).toContain('showValueLabels');
    expect(keys).toContain('valueLabelStyle');
    expect(keys.indexOf('valueLabelStyle')).toBe(keys.indexOf('showValueLabels') + 1);
  });

  it('pyramid matches funnel settings (legend + inside value labels)', () => {
    const s = getDefaultChartSettings('pyramid');
    expect(s.showValueLabels).toBe(true);
    expect(s.valueLabelStyle?.color).toBe('#fff');
    expect(s.titleAlign).toBe('center');
    const keys = settingsFieldsFor('pyramid').map((f) => f.key);
    expect(keys).toContain('showLegend');
    expect(keys).toContain('showValueLabels');
    expect(keys).toContain('valueLabelStyle');
    expect(keys).not.toContain('borderRadius');
    expect(keys.indexOf('valueLabelStyle')).toBe(keys.indexOf('showValueLabels') + 1);
  });

  it('sunburst charts expose value label settings without tree node fields', () => {
    for (const kind of ['sunburst', 'sunburstLevel'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showLegend).toBe(false);
      expect(s.valueLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('showValueLabels');
      expect(keys).toContain('valueLabelStyle');
      expect(keys).not.toContain('treeNodeSize');
      expect(keys).not.toContain('treeNodeColor');
      expect(keys).not.toContain('treeLineColor');
    }
  });

  it('sunburst kinds expose solid, corner radius, label rotate, and modal colors', () => {
    for (const kind of ['sunburst', 'sunburstLevel'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.sunburstSolid).toBe(true);
      expect(s.sunburstBorderRadius).toBe(4);
      expect(s.sunburstBorderWidth).toBe(2);
      expect(s.sunburstBorderColor).toBe('#ffffff');
      expect(s.sunburstLabelRotate).toBe('radial');
      expect(s.sunburstColorMode).toBe(kind === 'sunburstLevel' ? 'level' : 'group');
      expect(s.sunburstLevelColors).toEqual([]);
      expect(s.sunburstGroupColors).toEqual({});
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('sunburstSolid');
      expect(keys).toContain('sunburstBorderRadius');
      expect(keys).toContain('sunburstBorderWidth');
      expect(keys).toContain('sunburstBorderColor');
      expect(keys).toContain('sunburstLabelRotate');
      expect(keys).toContain('sunburstColorMode');
      expect(keys).toContain('sunburstColors');
    }
  });

  it('hierarchy trees expose node size and color in properties', () => {
    for (const kind of ['treeLR', 'treeRL', 'treeTB', 'treeBT', 'radialTree'] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.treeNodeSize).toBe(kind === 'radialTree' ? 7 : 10);
      expect(s.treeNodeColor).toBe('#10b981');
      expect(s.treeLineColor).toBe('#c6d2e8');
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('treeNodeSize');
      expect(keys).toContain('treeNodeColor');
      expect(keys).toContain('treeLineColor');
    }
    for (const kind of ['treemap'] as const) {
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).not.toContain('treeNodeSize');
      expect(keys).not.toContain('treeNodeColor');
      expect(keys).not.toContain('treeLineColor');
    }
  });

  it('gauge exposes angle, ticks, and value label style without legend', () => {
    const s = getDefaultChartSettings('gauge');
    expect(s.startAngle).toBe(180);
    expect(s.gaugeLineWidth).toBe(16);
    expect(s.showGaugeTicks).toBe(true);
    expect(s.showCategoryName).toBe(true);
    expect(s.showValueLabels).toBe(true);
    expect(s.valueLabelStyle).toBeTruthy();

    const keys = settingsFieldsFor('gauge').map((f) => f.key);
    expect(keys).toContain('startAngle');
    expect(keys).toContain('gaugeLineWidth');
    expect(keys).toContain('showGaugeTicks');
    expect(keys).toContain('showCategoryName');
    expect(keys).toContain('showValueLabels');
    expect(keys).toContain('valueLabelStyle');
    expect(keys).not.toContain('showLegend');
    expect(keys).not.toContain('endAngle');
  });

  it('gaugeRing omits angle and defaults ticks off', () => {
    const s = getDefaultChartSettings('gaugeRing');
    expect(s.gaugeLineWidth).toBe(18);
    expect(s.showGaugeTicks).toBe(false);
    expect(s.showCategoryName).toBe(true);
    expect(s.showValueLabels).toBe(true);
    expect(s.valueLabelStyle).toBeTruthy();

    const keys = settingsFieldsFor('gaugeRing').map((f) => f.key);
    expect(keys).not.toContain('startAngle');
    expect(keys).not.toContain('endAngle');
    expect(keys).toContain('gaugeLineWidth');
    expect(keys).toContain('showGaugeTicks');
    expect(keys).toContain('showCategoryName');
    expect(keys).toContain('showValueLabels');
    expect(keys).toContain('valueLabelStyle');
    expect(keys).not.toContain('showLegend');
  });

  it('progressBar exposes bar height and label toggles without legend/angle', () => {
    const s = getDefaultChartSettings('progressBar');
    expect(s.barWidth).toBe(16);
    expect(s.showValueLabels).toBe(true);
    expect(s.valueLabelStyle).toBeTruthy();

    const keys = settingsFieldsFor('progressBar').map((f) => f.key);
    expect(keys).toContain('barWidth');
    expect(keys).toContain('showValueLabels');
    expect(keys).toContain('valueLabelStyle');
    expect(keys).not.toContain('showCategoryName');
    expect(keys).not.toContain('showLegend');
    expect(keys).not.toContain('startAngle');
    expect(keys).not.toContain('showGaugeTicks');
  });
});
