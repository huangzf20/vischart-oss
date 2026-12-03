import { describe, expect, it } from 'vitest';
import {
  chartGroups,
  estimateHierarchyTreeFrameSize,
  getChartGroup,
  getChartTypeDef,
  hasFixedDataTableColumns,
  hasFixedDataTableRows,
  isSingleValueChart,
  isSunburstChart,
  shouldResetDataForChartTypeChange,
} from './chartTypes';

describe('fixed data table constraints', () => {
  it('locks gauge rows and columns; gaugeRing/progressBar lock columns only', () => {
    expect(hasFixedDataTableRows('gauge')).toBe(true);
    expect(hasFixedDataTableRows('gaugeRing')).toBe(false);
    expect(hasFixedDataTableRows('progressBar')).toBe(false);
    expect(hasFixedDataTableRows('bar')).toBe(false);

    expect(hasFixedDataTableColumns('gauge')).toBe(true);
    expect(hasFixedDataTableColumns('gaugeRing')).toBe(true);
    expect(hasFixedDataTableColumns('progressBar')).toBe(true);
    expect(hasFixedDataTableColumns('bar')).toBe(false);
  });
});

describe('estimateHierarchyTreeFrameSize', () => {
  it('grows L→R height with leaf count', () => {
    const small = estimateHierarchyTreeFrameSize('treeLR', 5);
    const large = estimateHierarchyTreeFrameSize('treeLR', 25);
    expect(large.height).toBeGreaterThan(small.height);
    expect(large.width).toBe(640);
  });

  it('grows T→B width with leaf count', () => {
    const size = estimateHierarchyTreeFrameSize('treeTB', 25);
    expect(size.width).toBeGreaterThan(520);
    expect(size.height).toBe(540);
  });

  it('sizes radial trees as a square from leaf count', () => {
    const size = estimateHierarchyTreeFrameSize('radialTree', 25);
    expect(size.width).toBe(size.height);
    expect(size.width).toBeGreaterThanOrEqual(520);
  });
});

describe('pyramid chart type', () => {
  it('registers pyramid as a single-value other chart beside funnel', () => {
    expect(getChartTypeDef('pyramid').kind).toBe('pyramid');
    expect(getChartTypeDef('pyramid').label).toBe('Pyramid');
    expect(getChartGroup('pyramid')).toBe('other');
    expect(isSingleValueChart('pyramid')).toBe(true);
  });

  it('keeps funnel and pyramid data when switching between them', () => {
    expect(shouldResetDataForChartTypeChange('funnel', 'pyramid')).toBe(false);
    expect(shouldResetDataForChartTypeChange('pyramid', 'funnel')).toBe(false);
  });
});

describe('shouldResetDataForChartTypeChange', () => {
  it('resets data when changing into a different map chart', () => {
    expect(shouldResetDataForChartTypeChange('bar', 'mapLines')).toBe(true);
    expect(shouldResetDataForChartTypeChange('map', 'mapScatter')).toBe(true);
  });

  it('resets data when entering or leaving relationship edge charts', () => {
    expect(shouldResetDataForChartTypeChange('bar', 'graph')).toBe(true);
    expect(shouldResetDataForChartTypeChange('graph', 'bar')).toBe(true);
    expect(shouldResetDataForChartTypeChange('sankey', 'line')).toBe(true);
  });

  it('preserves data within relationship kinds and non-shape changes', () => {
    expect(shouldResetDataForChartTypeChange('graph', 'circularGraph')).toBe(false);
    expect(shouldResetDataForChartTypeChange('graph', 'sankey')).toBe(false);
    expect(shouldResetDataForChartTypeChange('mapLines', 'mapLines')).toBe(false);
    expect(shouldResetDataForChartTypeChange('bar', 'line')).toBe(false);
  });
});

describe('sunburst chart group', () => {
  it('registers a Sunburst group', () => {
    expect(chartGroups.some((g) => g.id === 'sunburst' && g.label === 'Sunburst')).toBe(true);
  });

  it('exposes Groups and Levels kinds', () => {
    expect(getChartGroup('sunburst')).toBe('sunburst');
    expect(getChartGroup('sunburstLevel')).toBe('sunburst');
    expect(isSunburstChart('sunburst')).toBe(true);
    expect(isSunburstChart('sunburstLevel')).toBe(true);
    expect(getChartTypeDef('sunburst').label).toBe('Groups');
    expect(getChartTypeDef('sunburstLevel').label).toBe('Levels');
  });

  it('keeps treemap and node-link trees in tree', () => {
    expect(getChartGroup('treemap')).toBe('tree');
    expect(getChartGroup('treeLR')).toBe('tree');
    expect(isSunburstChart('treemap')).toBe(false);
  });

  it('gives each sunburst kind distinct default sample paths', () => {
    const group = getChartTypeDef('sunburst').defaultData.xAxis;
    const level = getChartTypeDef('sunburstLevel').defaultData.xAxis;
    expect(group.some((p) => p.includes('Grandpa'))).toBe(true);
    expect(level.some((p) => /Fruity|Floral|Sweet/i.test(p))).toBe(true);
    expect(group.join('|')).not.toBe(level.join('|'));
  });
});
