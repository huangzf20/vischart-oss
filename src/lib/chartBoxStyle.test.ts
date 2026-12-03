import { describe, expect, it } from 'vitest';
import {
  createDefaultCanvasDocument,
  createDefaultChartElement,
  normalizeCanvasDocument,
} from './canvasModel';
import {
  chartBoxDropShadowCss,
  chartBoxShadowCss,
  migrateChartElementBoxStyle,
  resolveChartBoxStyle,
  type ChartBoxStyle,
} from './chartBoxStyle';

describe('chartBoxStyle', () => {
  it('resolveChartBoxStyle returns defaults when unset', () => {
    const chart = createDefaultChartElement('c1');
    expect(resolveChartBoxStyle(chart)).toEqual({
      backgroundColor: undefined,
      borderColor: '#d0d7e2',
      borderRadius: 0,
      borderWidth: 0,
      padding: 10,
      shadow: 'none',
    });
  });

  it('resolveChartBoxStyle keeps uniform padding override', () => {
    const chart = createDefaultChartElement('c1');
    chart.boxStyle = { padding: 24 };
    expect(resolveChartBoxStyle(chart).padding).toBe(24);
  });

  it('resolveChartBoxStyle collapses legacy per-side padding to max', () => {
    const chart = createDefaultChartElement('c1');
    chart.boxStyle = {
      paddingTop: 20,
      paddingRight: 4,
      paddingBottom: 16,
      paddingLeft: 8,
    } as ChartBoxStyle;
    expect(resolveChartBoxStyle(chart).padding).toBe(20);
  });

  it('migrateChartElementBoxStyle collapses legacy per-side padding', () => {
    const chart = createDefaultChartElement('c1');
    chart.boxStyle = {
      paddingTop: 20,
      paddingRight: 4,
      paddingBottom: 16,
      paddingLeft: 8,
    } as ChartBoxStyle;
    const migrated = migrateChartElementBoxStyle(chart);
    expect(migrated.boxStyle?.padding).toBe(20);
    expect(migrated.boxStyle).not.toHaveProperty('paddingTop');
    expect(migrated.boxStyle).not.toHaveProperty('paddingRight');
    expect(migrated.boxStyle).not.toHaveProperty('paddingBottom');
    expect(migrated.boxStyle).not.toHaveProperty('paddingLeft');
  });

  it('resolveChartBoxStyle prefers boxStyle over legacy chartSettings.backgroundColor', () => {
    const chart = createDefaultChartElement('c1');
    chart.boxStyle = { backgroundColor: '#ffffff' };
    chart.chartSettings = {
      ...chart.chartSettings,
      backgroundColor: '#ff0000',
    };
    expect(resolveChartBoxStyle(chart).backgroundColor).toBe('#ffffff');
  });

  it('resolveChartBoxStyle falls back to chartSettings.backgroundColor', () => {
    const chart = createDefaultChartElement('c1');
    chart.chartSettings = {
      ...chart.chartSettings,
      backgroundColor: '#abcdef',
    };
    expect(resolveChartBoxStyle(chart).backgroundColor).toBe('#abcdef');
  });

  it('migrateChartElementBoxStyle moves backgroundColor out of chartSettings', () => {
    const chart = createDefaultChartElement('c1');
    chart.chartSettings = {
      ...chart.chartSettings,
      backgroundColor: '#112233',
    };
    const migrated = migrateChartElementBoxStyle(chart);
    expect(migrated.boxStyle?.backgroundColor).toBe('#112233');
    expect(migrated.chartSettings?.backgroundColor).toBeUndefined();
  });

  it('migrateChartElementBoxStyle keeps existing boxStyle fields', () => {
    const chart = createDefaultChartElement('c1');
    const existing: ChartBoxStyle = {
      backgroundColor: '#fff',
      borderWidth: 2,
      borderColor: '#000',
      borderRadius: 8,
      shadow: 'medium',
    };
    chart.boxStyle = existing;
    chart.chartSettings = {
      ...chart.chartSettings,
      backgroundColor: '#legacy',
    };
    const migrated = migrateChartElementBoxStyle(chart);
    expect(migrated.boxStyle).toEqual(existing);
    expect(migrated.chartSettings?.backgroundColor).toBeUndefined();
  });

  it('chartBoxShadowCss maps presets', () => {
    expect(chartBoxShadowCss('none')).toBeUndefined();
    expect(chartBoxShadowCss('soft')).toMatch(/rgba/);
    expect(chartBoxShadowCss('medium')).toMatch(/rgba/);
    expect(chartBoxShadowCss('strong')).toMatch(/rgba/);
  });

  it('chartBoxDropShadowCss wraps the box-shadow value', () => {
    expect(chartBoxDropShadowCss('none')).toBeUndefined();
    expect(chartBoxDropShadowCss('soft')).toBe(
      `drop-shadow(${chartBoxShadowCss('soft')})`,
    );
  });

  it('normalizeCanvasDocument migrates chartSettings.backgroundColor into boxStyle', () => {
    const document = createDefaultCanvasDocument();
    const chart = createDefaultChartElement('chart-box');
    chart.chartSettings = {
      ...chart.chartSettings,
      backgroundColor: '#f5f7fb',
    };
    document.slides[0] = {
      ...document.slides[0],
      elements: [chart],
    };

    const normalized = normalizeCanvasDocument(document);
    const next = normalized.slides[0].elements[0];
    expect(next.type).toBe('chart');
    if (next.type !== 'chart') {
      return;
    }
    expect(next.boxStyle?.backgroundColor).toBe('#f5f7fb');
    expect(next.chartSettings?.backgroundColor).toBeUndefined();
  });
});
