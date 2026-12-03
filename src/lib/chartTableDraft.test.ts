import { describe, expect, it } from 'vitest';
import type { ChartData } from './canvasModel';
import {
  clearColumn,
  clearRow,
  clearRows,
  columnToTsv,
  deleteColumns,
  deleteRow,
  fromDraft,
  insertColumn,
  insertRow,
  pasteTsv,
  rowToTsv,
  rowsToTsv,
  setCellColor,
  setCellMarkPoint,
  setColumnColor,
  setRowColor,
  sortByColumn,
  toDraft,
} from './chartTableDraft';

const sample: ChartData = {
  xAxis: ['销售', '财务'],
  series: [
    { name: '员工人数', data: [78, 60] },
    { name: '营收', data: [120, 95] },
  ],
};

describe('toDraft / fromDraft', () => {
  it('round-trips ChartData', () => {
    expect(fromDraft(toDraft(sample))).toEqual(sample);
  });

  it('creates a default numeric column when series is empty', () => {
    const draft = toDraft({ xAxis: [], series: [] });
    expect(draft.columns).toHaveLength(2);
    expect(draft.columns[0]?.format).toBe('text');
    expect(draft.columns[1]?.format).toBe('number');
    expect(draft.rows).toHaveLength(1);
  });

  it('parses non-numeric series cells as 0', () => {
    const draft = toDraft(sample);
    const row = draft.rows[0];
    if (!row) {
      throw new Error('expected row');
    }
    row.cells[1] = 'abc';
    expect(fromDraft(draft).series[0]?.data[0]).toBe(0);
  });

  it('fills empty series header with Series N', () => {
    const draft = toDraft(sample);
    const col = draft.columns[1];
    if (!col) {
      throw new Error('expected column');
    }
    col.name = '  ';
    expect(fromDraft(draft).series[0]?.name).toBe('Series 1');
  });

  it('round-trips column, row and cell colors', () => {
    const colored: ChartData = {
      xAxis: ['A', 'B'],
      series: [
        {
          name: 'S1',
          data: [1, 2],
          color: '#ff0000',
          pointColors: [null, '#00ff00'],
          markPoints: [false, true],
        },
      ],
      rowColors: ['#0000ff', null],
    };
    expect(fromDraft(toDraft(colored))).toEqual(colored);
  });

  it('round-trips series and row patterns with their slots', () => {
    const patterned: ChartData = {
      xAxis: ['A', 'B'],
      series: [
        { name: 'S1', data: [1, 2], pattern: 'dots' },
        { name: 'S2', data: [3, 4], pattern: 'diagonal' },
      ],
      rowPatterns: ['waves', null],
    };

    expect(fromDraft(toDraft(patterned))).toEqual(patterned);
  });

  it('round-trips CSS gradient column, row and cell colors', () => {
    const gradient = 'linear-gradient(135deg, #4285f4 0%, #34a853 100%)';
    const colored: ChartData = {
      xAxis: ['A', 'B'],
      series: [
        {
          name: 'S1',
          data: [1, 2],
          color: gradient,
          pointColors: [null, gradient],
          markPoints: [false, true],
        },
      ],
      rowColors: [gradient, null],
    };
    expect(fromDraft(toDraft(colored))).toEqual(colored);
  });

  it('omits color fields when nothing is colored', () => {
    const result = fromDraft(toDraft(sample));
    expect(result.rowColors).toBeUndefined();
    expect(result.series[0]?.color).toBeUndefined();
    expect(result.series[0]?.pointColors).toBeUndefined();
    expect(result.series[0]?.markPoints).toBeUndefined();
  });

  it('round-trips markPoints with cell colors', () => {
    const marked: ChartData = {
      xAxis: ['A', 'B'],
      series: [
        {
          name: 'S1',
          data: [1, 2],
          pointColors: [null, '#00ff00'],
          markPoints: [false, true],
        },
      ],
    };
    expect(fromDraft(toDraft(marked))).toEqual(marked);
  });

  it('infers markPoints from legacy pointColors when markPoints is absent', () => {
    const legacy: ChartData = {
      xAxis: ['A', 'B'],
      series: [{ name: 'S1', data: [1, 2], pointColors: [null, '#00ff00'] }],
    };
    const draft = toDraft(legacy);
    expect(draft.rows[0]?.markPoints).toEqual([false, false]);
    expect(draft.rows[1]?.markPoints).toEqual([false, true]);
    expect(fromDraft(draft).series[0]?.markPoints).toEqual([false, true]);
  });
});

describe('draft mutations', () => {
  it('refuses to delete the last numeric column', () => {
    const draft = toDraft({ xAxis: ['A'], series: [{ name: 'S', data: [1] }] });
    expect(deleteColumns(draft, [1])).toEqual(draft);
  });

  it('inserts a numeric column after the selected index', () => {
    const draft = toDraft(sample);
    const next = insertColumn(draft, 1, 'after');
    expect(next.columns).toHaveLength(4);
    expect(next.columns[2]?.format).toBe('number');
    expect(next.rows[0]?.cells).toHaveLength(4);
    expect(next.rows[0]?.cellColors).toHaveLength(4);
    expect(next.rows[0]?.markPoints).toHaveLength(4);
  });

  it('does not insert before the category column', () => {
    const draft = toDraft(sample);
    expect(insertColumn(draft, 0, 'before')).toEqual(draft);
  });

  it('sorts rows by selected column A-Z and keeps row colors attached', () => {
    const draft = setRowColor(toDraft(sample), 0, '#ff0000');
    const next = sortByColumn(draft, 0, 'asc');
    expect(next.rows.map((row) => row.cells[0])).toEqual(['财务', '销售']);
    expect(next.rows[1]?.color).toBe('#ff0000');
  });

  it('clears selected column data cells only', () => {
    const draft = toDraft(sample);
    const next = clearColumn(draft, 1);
    expect(next.columns[1]?.name).toBe('员工人数');
    expect(next.rows.every((row) => row.cells[1] === '')).toBe(true);
  });

  it('pastes TSV without expanding columns', () => {
    const draft = toDraft({ xAxis: ['A'], series: [{ name: 'S', data: [1] }] });
    const next = pasteTsv(draft, 0, 0, 'X\t9\tEXTRA\nY\t8\tEXTRA');
    expect(next.columns).toHaveLength(2);
    expect(next.rows.map((row) => row.cells)).toEqual([
      ['X', '9'],
      ['Y', '8'],
    ]);
  });

  it('exports column as TSV', () => {
    const draft = toDraft(sample);
    expect(columnToTsv(draft, 0)).toBe('销售\n财务');
  });

  it('exports row as TSV', () => {
    const draft = toDraft(sample);
    expect(rowToTsv(draft, 0)).toBe('销售\t78\t120');
  });

  it('inserts a row above and below', () => {
    const draft = toDraft(sample);
    const above = insertRow(draft, 1, 'above');
    expect(above.rows).toHaveLength(3);
    expect(above.rows[1]?.cells.every((cell) => cell === '')).toBe(true);
    const below = insertRow(draft, 0, 'below');
    expect(below.rows[1]?.cells.every((cell) => cell === '')).toBe(true);
  });

  it('deletes a row but refuses when only one remains', () => {
    const draft = toDraft(sample);
    expect(deleteRow(draft, 0).rows).toHaveLength(1);
    const single = toDraft({ xAxis: ['A'], series: [{ name: 'S', data: [1] }] });
    expect(deleteRow(single, 0)).toEqual(single);
  });

  it('clears a row without touching other rows', () => {
    const draft = toDraft(sample);
    const next = clearRow(draft, 0);
    expect(next.rows[0]?.cells.every((cell) => cell === '')).toBe(true);
    expect(next.rows[1]?.cells[0]).toBe('财务');
  });

  it('clears multiple rows and exports them as TSV', () => {
    const draft = toDraft(sample);
    const cleared = clearRows(draft, [0, 1]);
    expect(cleared.rows.every((row) => row.cells.every((cell) => cell === ''))).toBe(true);
    expect(rowsToTsv(draft, [1, 0])).toBe('销售\t78\t120\n财务\t60\t95');
  });
});

describe('colors', () => {
  it('sets and clears column color, refusing the category column', () => {
    const draft = toDraft(sample);
    const next = setColumnColor(draft, 1, '#123456');
    expect(next.columns[1]?.color).toBe('#123456');
    expect(setColumnColor(next, 1, null).columns[1]?.color).toBeNull();
    expect(setColumnColor(draft, 0, '#123456')).toEqual(draft);
  });

  it('sets row color', () => {
    const next = setRowColor(toDraft(sample), 1, '#abcdef');
    expect(next.rows[1]?.color).toBe('#abcdef');
    expect(next.rows[0]?.color).toBeNull();
  });

  it('sets cell color, refusing category cells', () => {
    const draft = toDraft(sample);
    const next = setCellColor(draft, 0, 2, '#505372');
    expect(next.rows[0]?.cellColors[2]).toBe('#505372');
    expect(fromDraft(next).series[1]?.pointColors).toEqual(['#505372', null]);
    expect(fromDraft(next).series[1]?.markPoints).toEqual([false, false]);
    expect(setCellColor(draft, 0, 0, '#505372')).toEqual(draft);
  });

  it('sets cell markPoint, refusing category cells', () => {
    const draft = toDraft(sample);
    const next = setCellMarkPoint(draft, 0, 1, true);
    expect(next.rows[0]?.markPoints[1]).toBe(true);
    expect(fromDraft(next).series[0]?.markPoints).toEqual([true, false]);
    expect(setCellMarkPoint(draft, 0, 0, true)).toEqual(draft);
  });

  it('mapLines draft uses From/To text columns and round-trips edgeTargets', () => {
    const edges: ChartData = {
      xAxis: ['New York', 'Chicago'],
      edgeTargets: ['Los Angeles', 'Miami'],
      series: [{ name: 'To', data: [1, 1] }],
    };
    const draft = toDraft(edges, { mapLines: true });
    expect(draft.columns).toHaveLength(2);
    expect(draft.columns[0]?.name).toBe('From');
    expect(draft.columns[0]?.format).toBe('text');
    expect(draft.columns[1]?.name).toBe('To');
    expect(draft.columns[1]?.format).toBe('text');
    expect(draft.rows.map((row) => row.cells)).toEqual([
      ['New York', 'Los Angeles'],
      ['Chicago', 'Miami'],
    ]);
    expect(fromDraft(draft, { mapLines: true })).toEqual(edges);
  });

  it('mapLines draft migrates legacy adjacency matrix into edge rows', () => {
    const matrix: ChartData = {
      xAxis: ['New York', 'Chicago'],
      series: [
        { name: 'Los Angeles', data: [95, 0] },
        { name: 'Miami', data: [0, 40] },
      ],
    };
    const draft = toDraft(matrix, { mapLines: true });
    expect(draft.rows.map((row) => row.cells)).toEqual([
      ['New York', 'Los Angeles'],
      ['Chicago', 'Miami'],
    ]);
    expect(fromDraft(draft, { mapLines: true }).edgeTargets).toEqual([
      'Los Angeles',
      'Miami',
    ]);
  });

  it('relationshipEdges draft uses source/target/value columns and round-trips', () => {
    const edges: ChartData = {
      xAxis: ['Alice', 'Bob'],
      edgeTargets: ['Carol', 'Carol'],
      series: [{ name: 'value', data: [5, 4] }],
    };
    const draft = toDraft(edges, { relationshipEdges: true });
    expect(draft.columns.map((column) => column.name)).toEqual([
      'source',
      'target',
      'value (Line Weight)',
    ]);
    expect(draft.columns.map((column) => column.format)).toEqual(['text', 'text', 'number']);
    expect(draft.rows.map((row) => row.cells)).toEqual([
      ['Alice', 'Carol', '5'],
      ['Bob', 'Carol', '4'],
    ]);
    expect(fromDraft(draft, { relationshipEdges: true })).toEqual(edges);
  });

  it('relationshipEdges draft migrates legacy adjacency matrix into edge rows', () => {
    const matrix: ChartData = {
      xAxis: ['Alice', 'Bob'],
      series: [
        { name: 'Bob', data: [5, 0] },
        { name: 'Carol', data: [3, 4] },
      ],
    };
    const draft = toDraft(matrix, { relationshipEdges: true });
    expect(draft.rows.map((row) => row.cells)).toEqual([
      ['Alice', 'Bob', '5'],
      ['Alice', 'Carol', '3'],
      ['Bob', 'Carol', '4'],
    ]);
    expect(fromDraft(draft, { relationshipEdges: true })).toEqual({
      xAxis: ['Alice', 'Alice', 'Bob'],
      edgeTargets: ['Bob', 'Carol', 'Carol'],
      series: [{ name: 'value', data: [5, 3, 4] }],
    });
  });
});
