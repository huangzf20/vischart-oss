import type { ChartData, ChartPatternPresetId, ChartSeries } from './canvasModel';

export type ColumnFormat = 'text' | 'number';

export type TableColumn = {
  id: string;
  name: string;
  format: ColumnFormat;
  /** Series color for this column (index >= 1); maps to echarts series itemStyle.color */
  color: string | null;
  /** Series fill texture, retained while the table editor mutates columns. */
  pattern?: ChartPatternPresetId | null;
};

export type TableRow = {
  cells: string[];
  /** Row color; maps to echarts data item itemStyle.color at this row index */
  color: string | null;
  /** Row fill texture, retained while the table editor mutates rows. */
  pattern?: ChartPatternPresetId | null;
  /** Per-cell colors aligned with cells; maps to series data point / markPoint color */
  cellColors: (string | null)[];
  /** Per-cell markPoint flags; category column is always false */
  markPoints: boolean[];
};

export type TableDraft = {
  columns: TableColumn[];
  rows: TableRow[];
};

export type DraftOptions = {
  /** mapLines: two text columns (From / To), one row per relation */
  mapLines?: boolean;
  /** graph/sankey: source / target / value columns, one row per edge */
  relationshipEdges?: boolean;
};

let idCounter = 0;

/** Create a unique column id for draft tables. */
export function createColumnId(): string {
  idCounter += 1;
  return `col-${idCounter}`;
}

function emptyRow(columnCount: number): TableRow {
  return {
    cells: Array.from({ length: columnCount }, () => ''),
    color: null,
    cellColors: Array.from({ length: columnCount }, () => null),
    markPoints: Array.from({ length: columnCount }, () => false),
  };
}

/** Resolve mark flag for a series point; infer from color when markPoints absent. */
function resolveSeriesMark(entry: ChartSeries, rowIndex: number): boolean {
  if (entry.markPoints) {
    return Boolean(entry.markPoints[rowIndex]);
  }
  return entry.pointColors?.[rowIndex] != null;
}

/** Convert adjacency-matrix ChartData into From/To edge rows. */
function edgesFromMatrix(data: ChartData): Array<{ from: string; to: string }> {
  return valuedEdgesFromMatrix(data).map(({ from, to }) => ({ from, to }));
}

/** Convert adjacency-matrix ChartData into source/target/value edge rows. */
function valuedEdgesFromMatrix(
  data: ChartData,
): Array<{ from: string; to: string; value: number; color: string | null }> {
  const edges: Array<{ from: string; to: string; value: number; color: string | null }> = [];
  for (const entry of data.series) {
    const target = entry.name.trim();
    if (!target) {
      continue;
    }
    data.xAxis.forEach((label, rowIndex) => {
      const source = label.trim();
      const value = entry.data[rowIndex] ?? 0;
      if (source && source !== target && value > 0) {
        edges.push({
          from: source,
          to: target,
          value,
          color: entry.pointColors?.[rowIndex] ?? null,
        });
      }
    });
  }
  return edges;
}

function toMapLinesDraft(data: ChartData): TableDraft {
  const edges =
    data.edgeTargets && data.edgeTargets.length > 0
      ? data.xAxis.map((from, index) => ({
          from,
          to: data.edgeTargets?.[index] ?? '',
        }))
      : edgesFromMatrix(data);
  const rowsSource = edges.length > 0 ? edges : [{ from: '', to: '' }];
  return {
    columns: [
      { id: createColumnId(), name: 'From', format: 'text', color: null },
      { id: createColumnId(), name: 'To', format: 'text', color: null },
    ],
    rows: rowsSource.map((edge) => ({
      cells: [edge.from, edge.to],
      color: null,
      cellColors: [null, null],
      markPoints: [false, false],
    })),
  };
}

function fromMapLinesDraft(draft: TableDraft): ChartData {
  const xAxis = draft.rows.map((row) => row.cells[0] ?? '');
  const edgeTargets = draft.rows.map((row) => row.cells[1] ?? '');
  return {
    xAxis,
    edgeTargets,
    series: [{ name: 'To', data: xAxis.map(() => 1) }],
  };
}

function toRelationshipEdgesDraft(data: ChartData): TableDraft {
  const valueSeries = data.series[0];
  const fromEdgeList = Boolean(data.edgeTargets && data.edgeTargets.length > 0);
  const edges = fromEdgeList
    ? data.xAxis.map((from, index) => ({
        from,
        to: data.edgeTargets?.[index] ?? '',
        value: valueSeries?.data[index] ?? 0,
        color: valueSeries?.pointColors?.[index] ?? null,
      }))
    : valuedEdgesFromMatrix(data);
  const rowsSource =
    edges.length > 0 ? edges : [{ from: '', to: '', value: 0, color: null as string | null }];
  return {
    columns: [
      { id: createColumnId(), name: 'source', format: 'text', color: null },
      { id: createColumnId(), name: 'target', format: 'text', color: null },
      {
        id: createColumnId(),
        name: 'value (Line Weight)',
        format: 'number',
        color: valueSeries?.color ?? null,
      },
    ],
    rows: rowsSource.map((edge, index) => ({
      cells: [edge.from, edge.to, edges.length === 0 ? '' : String(edge.value)],
      color: fromEdgeList ? (data.rowColors?.[index] ?? null) : null,
      cellColors: [null, null, edge.color],
      markPoints: [false, false, false],
    })),
  };
}

function fromRelationshipEdgesDraft(draft: TableDraft): ChartData {
  const xAxis = draft.rows.map((row) => row.cells[0] ?? '');
  const edgeTargets = draft.rows.map((row) => row.cells[1] ?? '');
  const valueColumn = draft.columns[2];
  const pointColors = draft.rows.map((row) => row.cellColors[2] ?? null);
  const hasPointColors = pointColors.some((color) => color !== null);
  const rowColors = draft.rows.map((row) => row.color);
  const hasRowColors = rowColors.some((color) => color !== null);
  return {
    xAxis,
    edgeTargets,
    series: [
      {
        name: 'value',
        data: draft.rows.map((row) => {
          const parsed = Number.parseFloat(row.cells[2] ?? '');
          return Number.isFinite(parsed) ? parsed : 0;
        }),
        ...(valueColumn?.color ? { color: valueColumn.color } : {}),
        ...(hasPointColors ? { pointColors } : {}),
      },
    ],
    ...(hasRowColors ? { rowColors } : {}),
  };
}

/** Convert ChartData into an editable table draft. */
export function toDraft(data: ChartData, options?: DraftOptions): TableDraft {
  if (options?.mapLines) {
    return toMapLinesDraft(data);
  }
  if (options?.relationshipEdges) {
    return toRelationshipEdgesDraft(data);
  }
  const series: ChartSeries[] =
    data.series.length > 0 ? data.series : [{ name: 'Series 1', data: [] }];
  const rowCount = Math.max(data.xAxis.length, ...series.map((entry) => entry.data.length), 1);
  const columns: TableColumn[] = [
    { id: createColumnId(), name: 'Category', format: 'text', color: null },
    ...series.map((entry, index) => ({
      id: createColumnId(),
      name: entry.name.trim() || `Series ${index + 1}`,
      format: 'number' as const,
      color: entry.color ?? null,
      pattern: entry.pattern ?? null,
    })),
  ];
  const rows: TableRow[] = Array.from({ length: rowCount }, (_, rowIndex) => ({
    cells: [
      data.xAxis[rowIndex] ?? '',
      ...series.map((entry) => {
        const value = entry.data[rowIndex];
        return value === undefined || value === null ? '' : String(value);
      }),
    ],
    color: data.rowColors?.[rowIndex] ?? null,
    pattern: data.rowPatterns?.[rowIndex] ?? null,
    cellColors: [null, ...series.map((entry) => entry.pointColors?.[rowIndex] ?? null)],
    markPoints: [false, ...series.map((entry) => resolveSeriesMark(entry, rowIndex))],
  }));
  return { columns, rows };
}

/** Convert a table draft back into ChartData (colors included when set). */
export function fromDraft(draft: TableDraft, options?: DraftOptions): ChartData {
  if (options?.mapLines) {
    return fromMapLinesDraft(draft);
  }
  if (options?.relationshipEdges) {
    return fromRelationshipEdgesDraft(draft);
  }
  const xAxis = draft.rows.map((row) => row.cells[0] ?? '');
  const series = draft.columns.slice(1).map((column, index) => {
    const pointColors = draft.rows.map((row) => row.cellColors[index + 1] ?? null);
    const hasPointColors = pointColors.some((color) => color !== null);
    const markPoints = draft.rows.map((row) => row.markPoints[index + 1] ?? false);
    const hasMarkPoints = markPoints.some(Boolean);
    // Persist flags whenever colors exist so unmarked+colored does not re-infer as marked.
    const persistMarks = hasMarkPoints || hasPointColors;
    return {
      name: column.name.trim() || `Series ${index + 1}`,
      data: draft.rows.map((row) => {
        const parsed = Number.parseFloat(row.cells[index + 1] ?? '');
        return Number.isFinite(parsed) ? parsed : 0;
      }),
      ...(column.color ? { color: column.color } : {}),
      ...(column.pattern ? { pattern: column.pattern } : {}),
      ...(hasPointColors ? { pointColors } : {}),
      ...(persistMarks ? { markPoints } : {}),
    };
  });
  const rowColors = draft.rows.map((row) => row.color);
  const hasRowColors = rowColors.some((color) => color !== null);
  const rowPatterns = draft.rows.map((row) => row.pattern ?? null);
  const hasRowPatterns = rowPatterns.some((pattern) => pattern !== null);
  return {
    xAxis,
    series: series.length > 0 ? series : [{ name: 'Series 1', data: xAxis.map(() => 0) }],
    ...(hasRowColors ? { rowColors } : {}),
    ...(hasRowPatterns ? { rowPatterns } : {}),
  };
}

function nextSeriesName(columns: TableColumn[]): string {
  const numericCount = columns.length; // includes category; Series N uses numeric index
  return `Series ${Math.max(1, numericCount)}`;
}

/** Whether a numeric column can be deleted (must keep ≥1). */
export function canDeleteColumn(draft: TableDraft, columnIndex: number): boolean {
  if (columnIndex <= 0) {
    return false;
  }
  return draft.columns.length > 2;
}

/** Whether a data row can be deleted (must keep ≥1). */
export function canDeleteRow(draft: TableDraft): boolean {
  return draft.rows.length > 1;
}

/** Insert a numeric column before or after the given index. */
export function insertColumn(
  draft: TableDraft,
  columnIndex: number,
  position: 'before' | 'after',
): TableDraft {
  if (columnIndex < 0 || columnIndex >= draft.columns.length) {
    return draft;
  }
  if (position === 'before' && columnIndex === 0) {
    return draft;
  }

  const insertAt = position === 'before' ? columnIndex : columnIndex + 1;
  const newColumn: TableColumn = {
    id: createColumnId(),
    name: nextSeriesName(draft.columns),
    format: 'number',
    color: null,
  };
  const columns = [
    ...draft.columns.slice(0, insertAt),
    newColumn,
    ...draft.columns.slice(insertAt),
  ];
  const rows = draft.rows.map((row) => ({
    ...row,
    cells: [...row.cells.slice(0, insertAt), '', ...row.cells.slice(insertAt)],
    cellColors: [...row.cellColors.slice(0, insertAt), null, ...row.cellColors.slice(insertAt)],
    markPoints: [
      ...row.markPoints.slice(0, insertAt),
      false,
      ...row.markPoints.slice(insertAt),
    ],
  }));
  return { columns, rows };
}

/** Delete columns by index; refuses category and last numeric column. */
export function deleteColumns(draft: TableDraft, columnIndexes: number[]): TableDraft {
  const toDelete = new Set(
    columnIndexes.filter((index) => canDeleteColumn(draft, index)),
  );
  if (toDelete.size === 0) {
    return draft;
  }

  // Keep at least one numeric column
  const remainingNumeric = draft.columns.length - 1 - toDelete.size;
  if (remainingNumeric < 1) {
    return draft;
  }

  const columns = draft.columns.filter((_, index) => !toDelete.has(index));
  const rows = draft.rows.map((row) => ({
    ...row,
    cells: row.cells.filter((_, index) => !toDelete.has(index)),
    cellColors: row.cellColors.filter((_, index) => !toDelete.has(index)),
    markPoints: row.markPoints.filter((_, index) => !toDelete.has(index)),
  }));
  return { columns, rows };
}

/** Sort data rows by a column (header row is not part of draft.rows). */
export function sortByColumn(
  draft: TableDraft,
  columnIndex: number,
  direction: 'asc' | 'desc',
): TableDraft {
  if (columnIndex < 0 || columnIndex >= draft.columns.length) {
    return draft;
  }

  const column = draft.columns[columnIndex];
  const rows = [...draft.rows].sort((left, right) => {
    const a = left.cells[columnIndex] ?? '';
    const b = right.cells[columnIndex] ?? '';
    if (column?.format === 'number') {
      const na = Number.parseFloat(a);
      const nb = Number.parseFloat(b);
      const av = Number.isFinite(na) ? na : Number.NEGATIVE_INFINITY;
      const bv = Number.isFinite(nb) ? nb : Number.NEGATIVE_INFINITY;
      return direction === 'asc' ? av - bv : bv - av;
    }
    return direction === 'asc' ? a.localeCompare(b, 'zh') : b.localeCompare(a, 'zh');
  });
  return { ...draft, rows };
}

/** Clear data cells in a column (keeps header name and colors). */
export function clearColumn(draft: TableDraft, columnIndex: number): TableDraft {
  if (columnIndex < 0 || columnIndex >= draft.columns.length) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.map((row) => ({
      ...row,
      cells: row.cells.map((cell, index) => (index === columnIndex ? '' : cell)),
    })),
  };
}

/** Clear data cells in a row (keeps row color). */
export function clearRow(draft: TableDraft, rowIndex: number): TableDraft {
  if (rowIndex < 0 || rowIndex >= draft.rows.length) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.map((row, index) =>
      index === rowIndex ? { ...row, cells: row.cells.map(() => '') } : row,
    ),
  };
}

/** Clear data cells in multiple rows (keeps row colors). */
export function clearRows(draft: TableDraft, rowIndexes: number[]): TableDraft {
  const toClear = new Set(
    rowIndexes.filter((index) => index >= 0 && index < draft.rows.length),
  );
  if (toClear.size === 0) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.map((row, index) =>
      toClear.has(index) ? { ...row, cells: row.cells.map(() => '') } : row,
    ),
  };
}

/** Paste TSV from an anchor cell; expands rows only, never columns. */
export function pasteTsv(
  draft: TableDraft,
  startRow: number,
  startCol: number,
  tsv: string,
): TableDraft {
  const parsed = tsv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line, index, lines) => !(index === lines.length - 1 && line === ''))
    .map((line) => line.split('\t'));

  if (parsed.length === 0) {
    return draft;
  }

  const neededRows = startRow + parsed.length;
  const rows = draft.rows.map((row) => ({ ...row, cells: [...row.cells] }));
  while (rows.length < neededRows) {
    rows.push(emptyRow(draft.columns.length));
  }

  for (let r = 0; r < parsed.length; r += 1) {
    const source = parsed[r] ?? [];
    const target = rows[startRow + r];
    if (!target) {
      continue;
    }
    for (let c = 0; c < source.length; c += 1) {
      const col = startCol + c;
      if (col >= draft.columns.length) {
        break;
      }
      target.cells[col] = source[c] ?? '';
    }
  }

  return { ...draft, rows };
}

/** Export a column's data cells as TSV. */
export function columnToTsv(draft: TableDraft, columnIndex: number): string {
  if (columnIndex < 0 || columnIndex >= draft.columns.length) {
    return '';
  }
  return draft.rows.map((row) => row.cells[columnIndex] ?? '').join('\n');
}

/** Export a row's data cells as TSV. */
export function rowToTsv(draft: TableDraft, rowIndex: number): string {
  const row = draft.rows[rowIndex];
  if (!row) {
    return '';
  }
  return row.cells.join('\t');
}

/** Export selected rows' data cells as TSV (sorted by row index). */
export function rowsToTsv(draft: TableDraft, rowIndexes: number[]): string {
  return [...new Set(rowIndexes)]
    .filter((index) => index >= 0 && index < draft.rows.length)
    .sort((left, right) => left - right)
    .map((index) => rowToTsv(draft, index))
    .join('\n');
}

/** Export a single cell value. */
export function cellToTsv(draft: TableDraft, rowIndex: number, columnIndex: number): string {
  return draft.rows[rowIndex]?.cells[columnIndex] ?? '';
}

/** Update a single cell value. */
export function setCell(
  draft: TableDraft,
  rowIndex: number,
  columnIndex: number,
  value: string,
): TableDraft {
  if (
    rowIndex < 0 ||
    rowIndex >= draft.rows.length ||
    columnIndex < 0 ||
    columnIndex >= draft.columns.length
  ) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.map((row, index) =>
      index === rowIndex
        ? {
            ...row,
            cells: row.cells.map((cell, cellIndex) =>
              cellIndex === columnIndex ? value : cell,
            ),
          }
        : row,
    ),
  };
}

/** Rename a column header. */
export function setColumnName(
  draft: TableDraft,
  columnIndex: number,
  name: string,
): TableDraft {
  if (columnIndex < 0 || columnIndex >= draft.columns.length) {
    return draft;
  }
  return {
    ...draft,
    columns: draft.columns.map((column, index) =>
      index === columnIndex ? { ...column, name } : column,
    ),
  };
}

/** Set column format; category column is always text. */
export function setColumnFormat(
  draft: TableDraft,
  columnIndex: number,
  format: ColumnFormat,
): TableDraft {
  if (columnIndex <= 0 || columnIndex >= draft.columns.length) {
    return draft;
  }
  return {
    ...draft,
    columns: draft.columns.map((column, index) =>
      index === columnIndex ? { ...column, format } : column,
    ),
  };
}

/** Set (or clear) a series column color; category column has no color. */
export function setColumnColor(
  draft: TableDraft,
  columnIndex: number,
  color: string | null,
): TableDraft {
  if (columnIndex <= 0 || columnIndex >= draft.columns.length) {
    return draft;
  }
  return {
    ...draft,
    columns: draft.columns.map((column, index) =>
      index === columnIndex ? { ...column, color } : column,
    ),
  };
}

/** Set (or clear) a row color. */
export function setRowColor(
  draft: TableDraft,
  rowIndex: number,
  color: string | null,
): TableDraft {
  if (rowIndex < 0 || rowIndex >= draft.rows.length) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.map((row, index) => (index === rowIndex ? { ...row, color } : row)),
  };
}

/** Set (or clear) a single data-cell color; category cells have no color. */
export function setCellColor(
  draft: TableDraft,
  rowIndex: number,
  columnIndex: number,
  color: string | null,
): TableDraft {
  if (
    rowIndex < 0 ||
    rowIndex >= draft.rows.length ||
    columnIndex <= 0 ||
    columnIndex >= draft.columns.length
  ) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.map((row, index) =>
      index === rowIndex
        ? {
            ...row,
            cellColors: row.cellColors.map((cellColor, cellIndex) =>
              cellIndex === columnIndex ? color : cellColor,
            ),
          }
        : row,
    ),
  };
}

/** Toggle markPoint on a numeric cell; category cells cannot be marked. */
export function setCellMarkPoint(
  draft: TableDraft,
  rowIndex: number,
  columnIndex: number,
  marked: boolean,
): TableDraft {
  if (
    rowIndex < 0 ||
    rowIndex >= draft.rows.length ||
    columnIndex <= 0 ||
    columnIndex >= draft.columns.length
  ) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.map((row, index) =>
      index === rowIndex
        ? {
            ...row,
            markPoints: row.markPoints.map((flag, cellIndex) =>
              cellIndex === columnIndex ? marked : flag,
            ),
          }
        : row,
    ),
  };
}

/** Insert an empty data row above or below the given index (appends when omitted). */
export function insertRow(
  draft: TableDraft,
  rowIndex?: number,
  position: 'above' | 'below' = 'below',
): TableDraft {
  const empty = emptyRow(draft.columns.length);
  if (rowIndex === undefined || rowIndex < 0 || rowIndex >= draft.rows.length) {
    return { ...draft, rows: [...draft.rows, empty] };
  }
  const insertAt = position === 'above' ? rowIndex : rowIndex + 1;
  return {
    ...draft,
    rows: [...draft.rows.slice(0, insertAt), empty, ...draft.rows.slice(insertAt)],
  };
}

/** Delete a data row; refuses when only one remains. */
export function deleteRow(draft: TableDraft, rowIndex: number): TableDraft {
  if (!canDeleteRow(draft) || rowIndex < 0 || rowIndex >= draft.rows.length) {
    return draft;
  }
  return {
    ...draft,
    rows: draft.rows.filter((_, index) => index !== rowIndex),
  };
}
