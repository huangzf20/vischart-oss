/**
 * Chart settings field visibility (Show legend → legend font).
 * @author Mike
 */
import { describe, expect, it } from 'vitest';
import { getDefaultChartSettings, settingsFieldsFor } from '../../lib/chartSettings';
import {
  isChartSettingsFieldVisible,
  resolveChartSettingsToggle,
} from './ChartSettingsFields';

describe('legendStyle visibility', () => {
  it('shows legend font when Show legend is effectively on but unset', () => {
    const settings = { ...getDefaultChartSettings('pie') };
    delete settings.showLegend;
    expect(settings.showLegend).toBeUndefined();

    const legendStyle = settingsFieldsFor('pie').find((field) => field.key === 'legendStyle');
    expect(legendStyle).toBeTruthy();

    const effectiveShowLegend = resolveChartSettingsToggle('showLegend', settings, {
      chartType: 'pie',
      seriesCount: 1,
    });
    expect(effectiveShowLegend).toBe(true);

    // Raw settings miss showLegend — visibility must use the effective toggle.
    expect(
      isChartSettingsFieldVisible(legendStyle!, (key) =>
        key === 'showLegend'
          ? resolveChartSettingsToggle(key, settings, { chartType: 'pie', seriesCount: 1 })
          : settings[key as keyof typeof settings],
      ),
    ).toBe(true);
  });

  it('hides legend font when Show legend is effectively off', () => {
    const settings = { ...getDefaultChartSettings('line') };
    delete settings.showLegend;

    const legendStyle = settingsFieldsFor('line').find((field) => field.key === 'legendStyle');
    expect(legendStyle).toBeTruthy();

    expect(
      resolveChartSettingsToggle('showLegend', settings, {
        chartType: 'line',
        seriesCount: 1,
      }),
    ).toBe(false);

    expect(
      isChartSettingsFieldVisible(legendStyle!, (key) =>
        key === 'showLegend'
          ? resolveChartSettingsToggle(key, settings, { chartType: 'line', seriesCount: 1 })
          : settings[key as keyof typeof settings],
      ),
    ).toBe(false);
  });
});
