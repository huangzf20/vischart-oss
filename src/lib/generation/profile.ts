import type { DataProfile, Dataset, TextArtifact } from './types';
import { MAX_DATA_PROFILE_ROW_CHARS } from './constants';

function buildSuggestedAngles(dataset: Dataset): string[] {
  const angles: string[] = [];
  const dateColumn = dataset.columns.find((column) => column.type === 'date');
  const numericColumns = dataset.columns.filter((column) => column.type === 'number');
  const categoryColumns = dataset.columns.filter((column) => column.type === 'string');

  if (dateColumn && numericColumns.length > 0) {
    angles.push(`time_series:${dateColumn.name}:${numericColumns[0].name}`);
  }

  if (categoryColumns.length > 0 && numericColumns.length > 0) {
    angles.push(`category_comparison:${categoryColumns[0].name}:${numericColumns[0].name}`);
  }

  if (numericColumns.length === 1 && dataset.rowCount <= 12) {
    angles.push(`distribution:${numericColumns[0].name}`);
  }

  if (angles.length === 0 && numericColumns.length > 0) {
    angles.push(`summary:${numericColumns[0].name}`);
  }

  return angles;
}

export function buildDataProfile(
  datasets: Dataset[],
  textArtifacts: TextArtifact[],
): DataProfile {
  let remainingRowChars = MAX_DATA_PROFILE_ROW_CHARS;

  return {
    hasRealData: datasets.length > 0,
    datasets: datasets.map((dataset) => {
      const numericSummaries = dataset.columns
        .filter((column) => column.type === 'number')
        .map((column) => {
          const values = dataset.rows
            .map((row) => row[column.name])
            .filter((value): value is number => typeof value === 'number');

          const total = values.reduce((sum, value) => sum + value, 0);

          return {
            column: column.name,
            min: values.length > 0 ? Math.min(...values) : 0,
            max: values.length > 0 ? Math.max(...values) : 0,
            mean: values.length > 0 ? total / values.length : 0,
          };
        });

      const rows: Dataset['rows'] = [];
      for (const row of dataset.rows) {
        const rowChars = JSON.stringify(row).length + 1;
        if (rowChars > remainingRowChars) {
          break;
        }
        rows.push(row);
        remainingRowChars -= rowChars;
      }

      return {
        name: dataset.sourceName,
        rowCount: dataset.rowCount,
        columns: dataset.columns,
        numericSummaries,
        rows,
        rowsTruncated: rows.length < dataset.rows.length,
        suggestedAngles: buildSuggestedAngles(dataset),
      };
    }),
    textArtifacts: textArtifacts.map((artifact) => ({
      name: artifact.sourceName,
      preview: artifact.content.slice(0, 400),
    })),
  };
}
