# Chart Properties + Data Table Modal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split chart Properties into Data entry + Chart Settings + Size & Position, and open a draft-based data table modal for full spreadsheet-style editing.

**Architecture:** Pure `chartTableDraft.ts` converts `ChartData` ↔ `TableDraft` and owns insert/delete/sort/paste/clear. `ChartDataTableModal` holds draft state and UI. `ElementInspector` drops the inline grid and opens the modal; commit writes via existing `onChange({ data, seriesLabel? })`.

**Tech Stack:** React 19, TypeScript, Vitest, existing CSS modules / design tokens.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/chartTableDraft.ts` | Types + pure draft ops |
| `src/lib/chartTableDraft.test.ts` | Unit tests for draft ops |
| `src/components/canvas/ChartDataTableModal.tsx` | Modal UI + context menu |
| `src/components/canvas/ChartDataTableModal.module.css` | Modal / grid / menu styles |
| `src/components/canvas/ElementInspector.tsx` | Chart Properties layout + open modal |
| `src/components/canvas/Inspector.module.css` | Data button + section tweaks; remove unused chartDataEditor if unused |
| `src/pages/CanvasPage.tsx` | Drop `onChartDataChange` wiring if prop removed |

---

### Task 1: chartTableDraft types + toDraft / fromDraft

**Files:**
- Create: `src/lib/chartTableDraft.ts`
- Test: `src/lib/chartTableDraft.test.ts`

- [ ] **Step 1: Write failing tests for toDraft / fromDraft**

```ts
import { describe, expect, it } from 'vitest';
import { fromDraft, toDraft } from './chartTableDraft';
import type { ChartData } from './canvasModel';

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
    expect(draft.columns[0].format).toBe('text');
    expect(draft.columns[1].format).toBe('number');
    expect(draft.rows).toHaveLength(1);
  });

  it('parses non-numeric series cells as 0', () => {
    const draft = toDraft(sample);
    draft.rows[0][1] = 'abc';
    expect(fromDraft(draft).series[0].data[0]).toBe(0);
  });

  it('fills empty series header with Series N', () => {
    const draft = toDraft(sample);
    draft.columns[1].name = '  ';
    expect(fromDraft(draft).series[0].name).toBe('Series 1');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/chartTableDraft.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement toDraft / fromDraft**

```ts
export type ColumnFormat = 'text' | 'number';

export type TableColumn = {
  id: string;
  name: string;
  format: ColumnFormat;
};

export type TableDraft = {
  columns: TableColumn[];
  rows: string[][];
};

let idCounter = 0;
export function createColumnId(): string {
  idCounter += 1;
  return `col-${idCounter}`;
}

export function toDraft(data: ChartData): TableDraft {
  const series = data.series.length > 0 ? data.series : [{ name: 'Series 1', data: [] }];
  const rowCount = Math.max(data.xAxis.length, ...series.map((s) => s.data.length), 1);
  const columns: TableColumn[] = [
    { id: createColumnId(), name: 'Category', format: 'text' },
    ...series.map((s, i) => ({
      id: createColumnId(),
      name: s.name || `Series ${i + 1}`,
      format: 'number' as const,
    })),
  ];
  const rows = Array.from({ length: rowCount }, (_, r) => [
    data.xAxis[r] ?? '',
    ...series.map((s) => String(s.data[r] ?? '')),
  ]);
  return { columns, rows };
}

export function fromDraft(draft: TableDraft): ChartData {
  const xAxis = draft.rows.map((row) => row[0] ?? '');
  const series = draft.columns.slice(1).map((col, i) => ({
    name: col.name.trim() || `Series ${i + 1}`,
    data: draft.rows.map((row) => {
      const parsed = Number.parseFloat(row[i + 1] ?? '');
      return Number.isFinite(parsed) ? parsed : 0;
    }),
  }));
  return {
    xAxis,
    series: series.length > 0 ? series : [{ name: 'Series 1', data: xAxis.map(() => 0) }],
  };
}
```

- [ ] **Step 4: Run tests — expect PASS**

- [ ] **Step 5: Commit** `feat: add chart table draft conversion`

---

### Task 2: Draft mutations (insert/delete/sort/clear/paste)

**Files:**
- Modify: `src/lib/chartTableDraft.ts`
- Test: `src/lib/chartTableDraft.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
describe('draft mutations', () => {
  it('refuses to delete the last numeric column', () => {
    const draft = toDraft({ xAxis: ['A'], series: [{ name: 'S', data: [1] }] });
    expect(deleteColumns(draft, [1])).toEqual(draft);
  });

  it('inserts a numeric column after the selected index', () => {
    const draft = toDraft(sample);
    const next = insertColumn(draft, 1, 'after');
    expect(next.columns).toHaveLength(4);
    expect(next.columns[2].format).toBe('number');
    expect(next.rows[0]).toHaveLength(4);
  });

  it('does not insert before the category column', () => {
    const draft = toDraft(sample);
    expect(insertColumn(draft, 0, 'before')).toEqual(draft);
  });

  it('sorts rows by selected column A-Z', () => {
    const draft = toDraft(sample);
    const next = sortByColumn(draft, 0, 'asc');
    expect(next.rows.map((r) => r[0])).toEqual(['财务', '销售']);
  });

  it('clears selected column data cells only', () => {
    const draft = toDraft(sample);
    const next = clearColumn(draft, 1);
    expect(next.columns[1].name).toBe('员工人数');
    expect(next.rows.every((r) => r[1] === '')).toBe(true);
  });

  it('pastes TSV without expanding columns', () => {
    const draft = toDraft({ xAxis: ['A'], series: [{ name: 'S', data: [1] }] });
    const next = pasteTsv(draft, 0, 0, 'X\t9\tEXTRA\nY\t8\tEXTRA');
    expect(next.columns).toHaveLength(2);
    expect(next.rows).toEqual([
      ['X', '9'],
      ['Y', '8'],
    ]);
  });

  it('exports column as TSV', () => {
    const draft = toDraft(sample);
    expect(columnToTsv(draft, 0)).toBe('销售\n财务');
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement mutations** (`insertColumn`, `deleteColumns`, `sortByColumn`, `clearColumn`, `pasteTsv`, `columnToTsv`, `insertRow`, `deleteRow`, `setCell`, `setColumnName`, `setColumnFormat`, `canDeleteColumn`, `canDeleteRow`)

Rules from spec:
- `columns.length >= 2`, `rows.length >= 1`
- No insert before category; no delete category
- New column: `format: 'number'`, name `Series N`
- Paste expands rows only, never columns
- Sort reorders data rows only

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit** `feat: add chart table draft mutations`

---

### Task 3: ChartDataTableModal UI

**Files:**
- Create: `src/components/canvas/ChartDataTableModal.tsx`
- Create: `src/components/canvas/ChartDataTableModal.module.css`

- [ ] **Step 1: Implement modal**

Props:
```ts
type Props = {
  data: ChartData;
  elementId: string;
  onCancel: () => void;
  onCommit: (data: ChartData) => void;
};
```

Behavior:
- Init draft via `toDraft(data)` on mount / when `elementId` changes (parent closes on selection change)
- Esc / backdrop / 取消 → `onCancel`
- 完成 → `onCommit(fromDraft(draft))`
- Column header click → select column
- Cell click → edit (controlled inputs)
- Context menu on column type header / header / selected column
- Toolbar: `+ 行` / delete row (optional, low cost)
- Copy/paste via menu + ⌘C/⌘V when menu open or column selected
- Style: follow TemplatePreviewModal backdrop + mockup purple column highlight (`#f3f0ff` / `#5b6cff`)

- [ ] **Step 2: Manual smoke in browser after Task 4**

- [ ] **Step 3: Commit** `feat: add ChartDataTableModal`

---

### Task 4: ElementInspector Properties layout

**Files:**
- Modify: `src/components/canvas/ElementInspector.tsx`
- Modify: `src/components/canvas/Inspector.module.css`
- Modify: `src/pages/CanvasPage.tsx` (remove `onChartDataChange` if unused)

- [ ] **Step 1: Restructure chart branch**

```
1. Data → [配置数据] button → opens ChartDataTableModal
2. Chart Settings → Title, Type, Metric/Series names, Palette
3. (FrameInspector stays in CanvasPage)
```

- Remove inline `chartDataEditor`
- Remove `onChartDataChange` prop
- On commit: `onChange({ data, seriesLabel: data.series.length === 1 ? data.series[0].name : undefined })` — only sync seriesLabel for single series
- Close modal if `element.id` changes while open (`useEffect`)

- [ ] **Step 2: Add `.dataAction` button styles matching inspector**

- [ ] **Step 3: Run `npm test` and `npm run build`**

- [ ] **Step 4: Commit** `feat: open chart data modal from properties`

---

## Spec Coverage Checklist

| Spec requirement | Task |
| --- | --- |
| Properties 三块 | Task 4 |
| Modal 草稿确认/取消 | Task 3 |
| xAxis + series 模型 | Task 1 |
| 右键菜单能力 | Task 2+3 |
| 下限 / 列格式 / 粘贴不扩列 | Task 2 |
| 选中元素变化关闭 | Task 3+4 |
| 单测 | Task 1+2 |
