import type { ChartData } from '../canvasModel';
import type {
  CreationPagePlan,
  PageDataItem,
  PageScalarData,
  PageThreeDimData,
  PageTwoDimData,
} from './types';

export function isScalarData(item: PageDataItem): item is PageScalarData {
  return 'name' in item && 'value' in item && !('xAxis' in item);
}

export function isTwoDimData(item: PageDataItem): item is PageTwoDimData {
  return (
    'xAxis' in item &&
    Array.isArray(item.series) &&
    item.series.length > 0 &&
    Array.isArray(item.series[0])
  );
}

export function isThreeDimData(item: PageDataItem): item is PageThreeDimData {
  return (
    'xAxis' in item &&
    Array.isArray(item.series) &&
    item.series.length > 0 &&
    typeof item.series[0] === 'object' &&
    item.series[0] !== null &&
    'name' in item.series[0] &&
    'data' in item.series[0]
  );
}

export function isChartDataItem(item: PageDataItem): item is PageTwoDimData | PageThreeDimData {
  return isTwoDimData(item) || isThreeDimData(item);
}

/** Convert a 2D or 3D page data block into canvas-native multi-series chart data. */
export function pageDataToChartData(item: PageTwoDimData | PageThreeDimData): ChartData {
  if (isThreeDimData(item)) {
    return {
      xAxis: item.xAxis,
      series: item.series.map((entry) => ({
        name: entry.name,
        data: [...entry.data],
      })),
    };
  }

  return {
    xAxis: item.xAxis,
    series: item.series.map((values, index) => ({
      name: `Series ${index + 1}`,
      data: [...values],
    })),
  };
}

export function scalarDataToDisplay(item: PageScalarData): { label: string; value: string } {
  return {
    label: item.name,
    value: String(item.value),
  };
}

export type PageDataNeeds = { chartNeed: number; scalarNeed: number };

/** Counts the chart-shaped and scalar-shaped blocks a page needs slots for. */
export function describePageDataNeeds(page: CreationPagePlan): PageDataNeeds {
  return {
    chartNeed: page.data.filter(isChartDataItem).length,
    scalarNeed: page.data.filter(isScalarData).length,
  };
}
