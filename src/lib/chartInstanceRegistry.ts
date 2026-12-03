import type * as echarts from 'echarts';

const chartInstances = new Map<string, echarts.ECharts>();

export function registerChartInstance(
  elementId: string,
  instance: echarts.ECharts | null,
): void {
  if (instance) {
    chartInstances.set(elementId, instance);
    return;
  }

  chartInstances.delete(elementId);
}

export function getChartInstance(elementId: string): echarts.ECharts | undefined {
  const instance = chartInstances.get(elementId);
  if (instance?.isDisposed()) {
    chartInstances.delete(elementId);
    return undefined;
  }

  return instance;
}
