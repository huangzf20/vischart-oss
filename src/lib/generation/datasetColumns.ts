import type { ChartDatum } from '../canvasModel';
import type { ChartDataSource, Dataset } from './types';

export function parseNumericValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (value === null || value === undefined || value === '') {
    return null;
  }

  const cleaned = String(value)
    .trim()
    .replace(/^\$/, '')
    .replace(/%$/, '')
    .replace(/,/g, '');

  if (cleaned.length === 0) {
    return null;
  }

  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? numeric : null;
}

function aggregateValue(
  values: number[],
  aggregation: 'avg' | 'count' | 'none' | 'sum',
): number {
  if (values.length === 0) {
    return 0;
  }

  switch (aggregation) {
    case 'avg':
      return values.reduce((sum, value) => sum + value, 0) / values.length;
    case 'count':
      return values.length;
    case 'sum':
    case 'none':
      return values.reduce((sum, value) => sum + value, 0);
  }
}

export function resolveDatasetColumnName(dataset: Dataset, columnName: string): string | null {
  const trimmed = columnName.trim();
  const exact = dataset.columns.find((column) => column.name === trimmed);
  if (exact) {
    return exact.name;
  }

  const lower = trimmed.toLowerCase();
  const caseInsensitive = dataset.columns.find((column) => column.name.toLowerCase() === lower)?.name;
  if (caseInsensitive) {
    return caseInsensitive;
  }

  const rowKeys = Object.keys(dataset.rows[0] ?? {});
  const rowExact = rowKeys.find((key) => key === trimmed);
  if (rowExact) {
    return rowExact;
  }

  return rowKeys.find((key) => key.toLowerCase() === lower) ?? null;
}

export function buildDatasetChartData(
  dataSource: Extract<ChartDataSource, { kind: 'dataset' }>,
  datasets: Dataset[],
): ChartDatum[] {
  const dataset = datasets[dataSource.datasetIndex];
  if (!dataset) {
    return [];
  }

  const dimensionColumn = resolveDatasetColumnName(dataset, dataSource.dimensionColumn);
  const metricColumn = resolveDatasetColumnName(dataset, dataSource.metricColumn);
  if (!dimensionColumn || !metricColumn) {
    return [];
  }

  const groups = new Map<string, number[]>();

  for (const [index, row] of dataset.rows.entries()) {
    const labelValue = row[dimensionColumn];
    const metricValue = row[metricColumn];
    const numeric = parseNumericValue(metricValue);

    if (numeric === null) {
      continue;
    }

    const label =
      labelValue === null || labelValue === undefined || String(labelValue).trim().length === 0
        ? `Row ${index + 1}`
        : String(labelValue).trim();

    const bucket = groups.get(label) ?? [];
    bucket.push(numeric);
    groups.set(label, bucket);
  }

  let data = [...groups.entries()].map(([label, values]) => ({
    label,
    value: Math.round(aggregateValue(values, dataSource.aggregation) * 100) / 100,
  }));

  data.sort((left, right) => right.value - left.value);

  if (dataSource.topN && data.length > dataSource.topN) {
    data = data.slice(0, dataSource.topN);
  }

  return data;
}

function numericParseRate(dataset: Dataset, columnName: string): number {
  const values = dataset.rows.map((row) => row[columnName]);
  const nonNull = values.filter((value) => value !== null && value !== undefined && value !== '');
  if (nonNull.length === 0) {
    return 0;
  }

  const parseable = nonNull.filter((value) => parseNumericValue(value) !== null);
  return parseable.length / nonNull.length;
}

export function pickChartColumns(
  dataset: Dataset,
): { dimensionColumn: string; metricColumn: string } | null {
  const metricCandidates = dataset.columns
    .map((column) => ({
      name: column.name,
      rate:
        column.type === 'number'
          ? 1
          : numericParseRate(dataset, column.name),
    }))
    .filter((column) => column.rate >= 0.5)
    .sort((left, right) => right.rate - left.rate);

  const metricColumn = metricCandidates[0]?.name;
  if (!metricColumn) {
    return null;
  }

  const dimensionCandidates = dataset.columns
    .filter((column) => column.name !== metricColumn)
    .sort((left, right) => {
      const priority = (type: string) => {
        if (type === 'string') {
          return 0;
        }
        if (type === 'date') {
          return 1;
        }
        return 2;
      };

      return priority(left.type) - priority(right.type);
    });

  const dimensionColumn = dimensionCandidates[0]?.name;
  if (!dimensionColumn) {
    return null;
  }

  return { dimensionColumn, metricColumn };
}

function buildInlineFromDataset(dataset: Dataset): Array<{ label: string; value: number }> {
  const picked = pickChartColumns(dataset);
  if (picked) {
    const groups = new Map<string, number>();

    for (const [index, row] of dataset.rows.entries()) {
      const labelValue = row[picked.dimensionColumn];
      const metricValue = parseNumericValue(row[picked.metricColumn]);
      const label =
        labelValue === null || labelValue === undefined
          ? `Row ${index + 1}`
          : String(labelValue).trim();

      if (!label || metricValue === null) {
        continue;
      }

      groups.set(label, (groups.get(label) ?? 0) + metricValue);
    }

    return [...groups.entries()]
      .map(([label, value]) => ({ label, value: Math.round(value * 100) / 100 }))
      .slice(0, 12);
  }

  for (const column of dataset.columns) {
    const values = dataset.rows
      .map((row, index) => ({
        label: `Row ${index + 1}`,
        value: parseNumericValue(row[column.name]),
      }))
      .filter((entry): entry is { label: string; value: number } => entry.value !== null);

    if (values.length > 0) {
      return values.slice(0, 12);
    }
  }

  return dataset.columns.slice(0, 6).map((column, index) => ({
    label: column.name || `Column ${index + 1}`,
    value: dataset.rowCount || index + 1,
  }));
}

export function buildChartDataSourceFromDataset(
  datasetIndex: number,
  dataset: Dataset,
): ChartDataSource {
  const picked = pickChartColumns(dataset);
  if (picked) {
    return {
      kind: 'dataset',
      datasetIndex,
      dimensionColumn: picked.dimensionColumn,
      metricColumn: picked.metricColumn,
      aggregation: 'sum',
      topN: 12,
    };
  }

  return {
    kind: 'inline',
    data: buildInlineFromDataset(dataset),
  };
}

export function ensureChartDataSource(
  dataSource: ChartDataSource,
  datasets: Dataset[],
): ChartDataSource {
  if (datasets.length === 0) {
    return dataSource;
  }

  if (dataSource.kind === 'dataset') {
    const datasetIndex = datasets[dataSource.datasetIndex] ? dataSource.datasetIndex : 0;
    const dataset = datasets[datasetIndex];
    if (!dataset) {
      return dataSource;
    }

    const resolved = resolveDatasetDataSource(datasetIndex, dataSource, dataset);
    if (resolved) {
      return resolved;
    }

    return buildChartDataSourceFromDataset(datasetIndex, dataset);
  }

  const validInline = dataSource.data.filter(
    (datum) => Number.isFinite(datum.value) && datum.label.trim().length > 0,
  );

  if (validInline.length > 0) {
    return dataSource;
  }

  return buildChartDataSourceFromDataset(0, datasets[0]);
}

function resolveDatasetDataSource(
  datasetIndex: number,
  dataSource: Extract<ChartDataSource, { kind: 'dataset' }>,
  dataset: Dataset,
): Extract<ChartDataSource, { kind: 'dataset' }> | null {
  const candidates: Extract<ChartDataSource, { kind: 'dataset' }>[] = [
    dataSource,
    {
      ...dataSource,
      dimensionColumn: dataSource.metricColumn,
      metricColumn: dataSource.dimensionColumn,
    },
  ];

  const autoPicked = pickChartColumns(dataset);
  if (autoPicked) {
    candidates.push({
      kind: 'dataset',
      datasetIndex,
      dimensionColumn: autoPicked.dimensionColumn,
      metricColumn: autoPicked.metricColumn,
      aggregation: dataSource.aggregation ?? 'sum',
      topN: dataSource.topN,
    });
  }

  for (const candidate of candidates) {
    if (buildDatasetChartData(candidate, [dataset]).length > 0) {
      return candidate;
    }
  }

  return null;
}
