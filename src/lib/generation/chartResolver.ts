import type { ChartData, ChartDatum, ChartKind } from '../canvasModel';
import type { ProjectType } from '../projectCatalog';
import { getChartGroup } from '../chartTypes';
import { buildDatasetChartData } from './datasetColumns';
import { GenerationError } from './errors';
import type { ChartDataSource, Dataset } from './types';

function resolveDatasetChartData(
  dataSource: Extract<ChartDataSource, { kind: 'dataset' }>,
  datasets: Dataset[],
): ChartDatum[] {
  const dataset = datasets[dataSource.datasetIndex];
  if (!dataset) {
    throw new GenerationError('CHART_RESOLUTION_FAILED', 'Referenced dataset is missing.');
  }

  const data = buildDatasetChartData(dataSource, datasets);

  if (data.length === 0) {
    throw new GenerationError(
      'CHART_RESOLUTION_FAILED',
      `Could not build chart data from columns "${dataSource.dimensionColumn}" and "${dataSource.metricColumn}".`,
    );
  }

  return data;
}

export function resolveChartData(
  dataSource: ChartDataSource,
  datasets: Dataset[],
): ChartDatum[] {
  if (dataSource.kind === 'inline') {
    const data = dataSource.data.filter(
      (datum) => Number.isFinite(datum.value) && datum.label.trim().length > 0,
    );
    if (data.length === 0) {
      throw new GenerationError('CHART_RESOLUTION_FAILED', 'Inline chart data is empty.');
    }
    return data;
  }

  return resolveDatasetChartData(dataSource, datasets);
}

export function inferChartType(
  data: ChartDatum[],
  preferred: ChartKind,
  projectType: ProjectType,
): ChartKind {
  void projectType;
  if (data.length > 8 && getChartGroup(preferred) === 'pie') {
    return 'bar';
  }

  return preferred;
}

export function inferChartTypeFromData(
  data: ChartData,
  preferred: ChartKind,
  projectType: ProjectType,
): ChartKind {
  const pointCount = data.xAxis.length;
  const seriesCount = data.series.length;
  void projectType;

  if (seriesCount > 1 && getChartGroup(preferred) === 'pie') {
    return 'bar';
  }

  if (pointCount > 8 && getChartGroup(preferred) === 'pie') {
    return 'bar';
  }

  return preferred;
}
