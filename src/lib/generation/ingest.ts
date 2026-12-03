import Papa from 'papaparse';
import ExcelJS from 'exceljs';
import { inferAttachmentKind } from '../attachments';
import { GenerationError } from './errors';
import {
  MAX_ATTACHMENT_BYTES,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  MAX_TEXT_CHARS,
  SUPPORTED_ATTACHMENT_EXTENSIONS,
} from './constants';
import { parseNumericValue } from './datasetColumns';
import type { ColumnType, Dataset, DatasetColumn, TextArtifact } from './types';

function getExtension(fileName: string): string {
  return fileName.split('.').pop()?.toLowerCase() ?? '';
}

function assertSupportedFile(fileName: string): void {
  const extension = getExtension(fileName);
  const kind = inferAttachmentKind(fileName);

  if (
    kind === 'pdf' ||
    kind === 'word' ||
    kind === 'image' ||
    !SUPPORTED_ATTACHMENT_EXTENSIONS.has(extension)
  ) {
    throw new GenerationError(
      'UNSUPPORTED_FILE_TYPE',
      `Unsupported file type for MVP: ${fileName}. Use CSV, TSV, XLSX, JSON, TXT, or Markdown.`,
    );
  }
}

function assertFileSize(buffer: Buffer, fileName: string): void {
  if (buffer.byteLength > MAX_ATTACHMENT_BYTES) {
    throw new GenerationError(
      'FILE_TOO_LARGE',
      `${fileName} exceeds the ${MAX_ATTACHMENT_BYTES / (1024 * 1024)}MB limit.`,
    );
  }
}

function inferColumnType(values: unknown[]): ColumnType {
  const samples = values.filter((value) => value !== null && value !== '').slice(0, 20);
  if (samples.length === 0) {
    return 'unknown';
  }

  if (samples.every((value) => typeof value === 'number' && Number.isFinite(value))) {
    return 'number';
  }

  if (
    samples.every((value) => {
      if (typeof value !== 'string') {
        return false;
      }
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) && /\d{4}/.test(value);
    })
  ) {
    return 'date';
  }

  if (samples.every((value) => typeof value === 'boolean')) {
    return 'boolean';
  }

  return 'string';
}

function normalizeCellValue(value: unknown): string | number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }

  const numeric = parseNumericValue(value);
  if (numeric !== null) {
    return numeric;
  }

  return String(value).trim();
}

function normalizeColumnName(name: string): string {
  return name.replace(/^\uFEFF/, '').trim();
}

function buildDataset(
  sourceName: string,
  rows: Record<string, string | number | null>[],
): Dataset {
  const limitedRows = rows.slice(0, MAX_TABLE_ROWS);
  const columnNames = Object.keys(limitedRows[0] ?? {}).slice(0, MAX_TABLE_COLUMNS);

  const columns: DatasetColumn[] = columnNames.map((name) => {
    const values = limitedRows.map((row) => row[name]);
    const nonNull = values.filter((value) => value !== null);
    const nullRate =
      values.length === 0 ? 0 : (values.length - nonNull.length) / values.length;

    return {
      name,
      type: inferColumnType(values),
      sampleValues: nonNull.slice(0, 5).map((value) => value as string | number),
      nullRate,
    };
  });

  return {
    id: `dataset-${sourceName}`,
    sourceName,
    kind: 'spreadsheet',
    rowCount: limitedRows.length,
    columns,
    rows: limitedRows.map((row) => {
      const normalized: Record<string, string | number | null> = {};
      for (const name of columnNames) {
        normalized[name] = row[name] ?? null;
      }
      return normalized;
    }),
  };
}

function excelCellValue(value: ExcelJS.CellValue): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  if ('result' in value) {
    return value.result;
  }
  if ('richText' in value) {
    return value.richText.map((part) => part.text).join('');
  }
  if ('text' in value) {
    return value.text;
  }
  return String(value);
}

async function parseSpreadsheetBuffer(buffer: Buffer, sourceName: string): Promise<Dataset> {
  const extension = getExtension(sourceName);

  if (extension === 'csv' || extension === 'tsv') {
    const parsed = Papa.parse<Record<string, string>>(buffer.toString('utf8'), {
      header: true,
      skipEmptyLines: true,
      delimiter: extension === 'tsv' ? '\t' : undefined,
    });

    if (parsed.data.length === 0) {
      throw new GenerationError('PARSE_FAILED', `Could not parse ${sourceName}.`);
    }

    const rows = parsed.data.map((row) => {
      const normalized: Record<string, string | number | null> = {};
      for (const [key, value] of Object.entries(row)) {
        const columnName = normalizeColumnName(key);
        if (columnName.length === 0) {
          continue;
        }
        normalized[columnName] = normalizeCellValue(value);
      }
      return normalized;
    });

    return buildDataset(sourceName, rows);
  }

  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new GenerationError('PARSE_FAILED', `${sourceName} does not contain a worksheet.`);
    }

    const headers: Array<{ column: number; name: string }> = [];
    sheet.getRow(1).eachCell({ includeEmpty: false }, (cell, column) => {
      if (headers.length >= MAX_TABLE_COLUMNS) {
        return;
      }
      const name = normalizeColumnName(String(excelCellValue(cell.value) ?? ''));
      if (name) {
        headers.push({ column, name });
      }
    });

    const rows: Record<string, string | number | null>[] = [];
    for (
      let rowNumber = 2;
      rowNumber <= sheet.rowCount && rows.length < MAX_TABLE_ROWS;
      rowNumber += 1
    ) {
      const row = sheet.getRow(rowNumber);
      const normalized: Record<string, string | number | null> = {};
      let hasValue = false;
      for (const header of headers) {
        const value = normalizeCellValue(excelCellValue(row.getCell(header.column).value));
        normalized[header.name] = value;
        hasValue ||= value !== null;
      }
      if (hasValue) {
        rows.push(normalized);
      }
    }

    if (headers.length === 0 || rows.length === 0) {
      throw new GenerationError('PARSE_FAILED', `Could not parse ${sourceName}.`);
    }
    return buildDataset(sourceName, rows);
  } catch (error) {
    if (error instanceof GenerationError) {
      throw error;
    }
    throw new GenerationError('PARSE_FAILED', `Could not parse ${sourceName}.`);
  }
}

function parseJsonBuffer(buffer: Buffer, sourceName: string): Dataset | TextArtifact {
  let parsed: unknown;
  try {
    parsed = JSON.parse(buffer.toString('utf8'));
  } catch {
    throw new GenerationError('PARSE_FAILED', `Could not parse JSON in ${sourceName}.`);
  }

  const rows = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { data?: unknown }).data)
      ? (parsed as { data: unknown[] }).data
      : null;

  if (!rows || rows.length === 0 || typeof rows[0] !== 'object' || rows[0] === null) {
    return {
      id: `text-${sourceName}`,
      sourceName,
      content: JSON.stringify(parsed, null, 2).slice(0, MAX_TEXT_CHARS),
    };
  }

  const normalizedRows = rows.map((row) => {
    const normalized: Record<string, string | number | null> = {};
    for (const [key, value] of Object.entries(row as Record<string, unknown>)) {
      normalized[key] = normalizeCellValue(value);
    }
    return normalized;
  });

  return buildDataset(sourceName, normalizedRows);
}

function parseTextBuffer(buffer: Buffer, sourceName: string): TextArtifact {
  return {
    id: `text-${sourceName}`,
    sourceName,
    content: buffer.toString('utf8').slice(0, MAX_TEXT_CHARS),
  };
}

export type IngestResult = {
  datasets: Dataset[];
  textArtifacts: TextArtifact[];
};

export async function ingestFiles(
  files: Array<{ buffer: Buffer; name: string }>,
): Promise<IngestResult> {
  const datasets: Dataset[] = [];
  const textArtifacts: TextArtifact[] = [];

  for (const file of files) {
    assertSupportedFile(file.name);
    assertFileSize(file.buffer, file.name);

    const extension = getExtension(file.name);
    const kind = inferAttachmentKind(file.name);

    if (kind === 'spreadsheet') {
      datasets.push(await parseSpreadsheetBuffer(file.buffer, file.name));
      continue;
    }

    if (extension === 'json') {
      const result = parseJsonBuffer(file.buffer, file.name);
      if ('rows' in result) {
        datasets.push(result);
      } else {
        textArtifacts.push(result);
      }
      continue;
    }

    textArtifacts.push(parseTextBuffer(file.buffer, file.name));
  }

  return { datasets, textArtifacts };
}
