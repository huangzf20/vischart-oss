/**
 * Collect place / region labels that map charts need to geocode.
 * Author: Mike
 */
import type { ChartElement } from './canvasModel';
import { resolveChartLabels } from './chartOptions';

export function collectMapPlaceNames(chart: ChartElement): string[] {
  const labels = resolveChartLabels(chart);
  const names = new Set<string>();
  for (const label of labels) {
    if (label.trim()) {
      names.add(label.trim());
    }
  }
  if (chart.chartType === 'mapLines') {
    const targets = chart.data.edgeTargets;
    if (targets) {
      for (const target of targets) {
        if (target.trim()) {
          names.add(target.trim());
        }
      }
    } else {
      for (const series of chart.data.series) {
        if (series.name.trim()) {
          names.add(series.name.trim());
        }
      }
    }
  }
  return [...names];
}
