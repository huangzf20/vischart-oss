# Sunburst Chart Group Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split sunburst out of the Tree insert group into a dedicated Sunburst group with four kinds (Classic, Rounded Ring, Multi-level, Radial Labels), each with its own sample data and ECharts preset.

**Architecture:** Follow the pie/donut pattern: four `ChartKind`s under a new `ChartGroupId` `'sunburst'`. Keep kind id `sunburst` for Classic (no document migration). Route option building via `group === 'sunburst'` into a dedicated builder (extracted from today’s `buildTreeOption` sunburst branch). Settings reuse tree-style legend/value-label fields via `group === 'sunburst'`.

**Tech Stack:** TypeScript, ECharts sunburst series (`radius`, `itemStyle.borderRadius`, `levels`, radial labels), Vitest, existing hierarchy path data (`category` cells as `a/b/c`).

**Spec:** `docs/superpowers/specs/2026-07-16-sunburst-chart-group-design.md`

---

## File map

| File | Responsibility |
| --- | --- |
| `src/lib/canvasModel.ts` | Extend `ChartKind` with three new kinds |
| `src/lib/chartTypes.ts` | Add `sunburst` group; sample datasets; defs; `isSunburstChart` |
| `src/lib/chartTypes.test.ts` | Group membership + helper tests |
| `src/lib/chartSettings.ts` | Defaults/fields for sunburst group; `kindList` |
| `src/lib/chartSettings.test.ts` | Settings coverage for all sunburst kinds |
| `src/lib/chartOptions.ts` | `buildSunburstOption` for four presets; dispatch |
| `src/lib/chartOptions.test.ts` | Option assertions per kind |
| `scripts/generate-chart-previews.mjs` | SVG tiles for four kinds |
| `public/chart-previews/*.svg` | Generated preview assets |

---

### Task 1: Types, group, sample data, registry

**Files:**
- Modify: `src/lib/canvasModel.ts`
- Modify: `src/lib/chartTypes.ts`
- Modify: `src/lib/chartTypes.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `src/lib/chartTypes.test.ts`:

```ts
import {
  chartGroups,
  getChartGroup,
  getChartTypeDef,
  isSunburstChart,
  estimateHierarchyTreeFrameSize,
  shouldResetDataForChartTypeChange,
} from './chartTypes';

describe('sunburst chart group', () => {
  it('registers a Sunburst group between Tree and Other (or after Tree)', () => {
    expect(chartGroups.some((g) => g.id === 'sunburst' && g.label === 'Sunburst')).toBe(true);
  });

  it('places all sunburst kinds in the sunburst group', () => {
    for (const kind of [
      'sunburst',
      'sunburstRounded',
      'sunburstFlavor',
      'sunburstBooks',
    ] as const) {
      expect(getChartGroup(kind)).toBe('sunburst');
      expect(isSunburstChart(kind)).toBe(true);
    }
  });

  it('keeps treemap and node-link trees in tree', () => {
    expect(getChartGroup('treemap')).toBe('tree');
    expect(getChartGroup('treeLR')).toBe('tree');
    expect(isSunburstChart('treemap')).toBe(false);
  });

  it('gives each sunburst kind distinct default sample paths', () => {
    const classic = getChartTypeDef('sunburst').defaultData.xAxis;
    const rounded = getChartTypeDef('sunburstRounded').defaultData.xAxis;
    const flavor = getChartTypeDef('sunburstFlavor').defaultData.xAxis;
    const books = getChartTypeDef('sunburstBooks').defaultData.xAxis;
    expect(classic.some((p) => p.includes('Grandpa'))).toBe(true);
    expect(rounded.length).toBeGreaterThan(0);
    expect(flavor.some((p) => /Fruity|Floral|Sweet/i.test(p))).toBe(true);
    expect(books.some((p) => /Fiction|Technology|Non-fiction/i.test(p))).toBe(true);
    // At least two kinds differ so inserts are not identical
    expect(new Set([classic.join('|'), flavor.join('|'), books.join('|')]).size).toBe(3);
  });
});
```

Keep existing `estimateHierarchyTreeFrameSize` / `shouldResetDataForChartTypeChange` imports working (merge import lists; do not duplicate `describe` imports).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/lib/chartTypes.test.ts`

Expected: FAIL — `isSunburstChart` / new kinds / group missing.

- [ ] **Step 3: Extend `ChartKind` in `canvasModel.ts`**

Replace the Tree section of `ChartKind` with:

```ts
  // Tree
  | 'treeLR'
  | 'treeRL'
  | 'treeTB'
  | 'treeBT'
  | 'radialTree'
  | 'treemap'
  // Sunburst
  | 'sunburst'
  | 'sunburstRounded'
  | 'sunburstFlavor'
  | 'sunburstBooks'
```

- [ ] **Step 4: Update `chartTypes.ts` group + helper + data + defs**

1. Add `'sunburst'` to `ChartGroupId`.
2. Insert `{ id: 'sunburst', label: 'Sunburst' }` in `chartGroups` immediately after the `tree` entry.
3. Add helper:

```ts
/** Sunburst ring charts (not node-link trees / treemap). */
export function isSunburstChart(kind: ChartKind): boolean {
  return getChartGroup(kind) === 'sunburst';
}
```

4. Add three sample datasets (path hierarchy convention). Keep each modest (~12–20 leaves).

```ts
const sunburstFamilyData = singleSeries(
  'Value',
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [
    'Grandpa/Uncle Nike/Cousin Jack',
    'Grandpa/Uncle Nike/Cousin Jenny',
    'Grandpa/Uncle Nike/Cousin Betty',
    'Grandpa/Father/Brother Peter',
    'Grandpa/Father/Me',
    'Grandpa/Father/Brother Carl',
    'Grandpa/Uncle Leo/Cousin Lucy',
    'Grandpa/Uncle Leo/Cousin Stella',
    'Grandpa/Uncle Leo/Cousin Ben',
    'Grandpa/Aunt Nancy/Cousin Anne',
    'Grandpa/Aunt Nancy/Cousin Sam',
    'Grandpa/Aunt Nancy/Cousin Joy',
  ],
);

const sunburstRoundedData = singleSeries(
  'Value',
  [8, 6, 5, 4, 7, 5, 4, 6, 5, 3, 4, 3],
  [
    'Root/Alpha/A1',
    'Root/Alpha/A2',
    'Root/Alpha/A3',
    'Root/Beta/B1',
    'Root/Beta/B2',
    'Root/Beta/B3',
    'Root/Gamma/G1',
    'Root/Gamma/G2',
    'Root/Delta/D1',
    'Root/Delta/D2',
    'Root/Delta/D3',
    'Root/Delta/D4',
  ],
);

const sunburstFlavorData: ChartData = {
  xAxis: [
    'Flavors/Fruity/Berry/Blackberry',
    'Flavors/Fruity/Berry/Raspberry',
    'Flavors/Fruity/Citrus/Lemon',
    'Flavors/Fruity/Citrus/Orange',
    'Flavors/Floral/Rose',
    'Flavors/Floral/Jasmine',
    'Flavors/Sweet/Vanilla',
    'Flavors/Sweet/Honey',
    'Flavors/Roasted/Cocoa',
    'Flavors/Roasted/Nutty',
    'Flavors/Spicy/Pepper',
    'Flavors/Spicy/Cinnamon',
  ],
  series: [
    {
      name: 'Value',
      data: [6, 5, 4, 4, 5, 4, 6, 5, 5, 4, 3, 3],
      pointColors: [
        '#e11d48',
        '#f43f5e',
        '#f59e0b',
        '#fbbf24',
        '#ec4899',
        '#f472b6',
        '#a855f7',
        '#c084fc',
        '#92400e',
        '#b45309',
        '#dc2626',
        '#ea580c',
      ],
    },
  ],
};

const sunburstBooksData = singleSeries(
  'Value',
  [5, 4, 4, 3, 5, 4, 3, 4, 5, 3, 4, 3],
  [
    'Library/Fiction/Novel/Clean Code',
    'Library/Fiction/Novel/Refactoring',
    'Library/Fiction/Poetry/Leaves',
    'Library/Non-fiction/Essay/On Writing',
    'Library/Non-fiction/History/Sapiens',
    'Library/Technology/Frontend/Three.js Guide',
    'Library/Technology/Frontend/React Patterns',
    'Library/Technology/Backend/Designing Data',
    'Library/Social Sciences/Psychology/Thinking Fast',
    'Library/Social Sciences/Sociology/Networks',
    'Library/Arts/Design/Grid Systems',
    'Library/Arts/Music/Counterpoint',
  ],
);
```

5. Replace the current sunburst def and add three new defs (after treemap; before Map):

```ts
  { kind: 'treemap', label: 'Treemap', group: 'tree', defaultTitle: 'Budget Allocation', defaultSeriesLabel: 'Value', color: '#0d9488', defaultData: treeData },
  // Sunburst
  { kind: 'sunburst', label: 'Classic', group: 'sunburst', defaultTitle: 'Family Tree', defaultSeriesLabel: 'Value', color: '#14b8a6', defaultData: sunburstFamilyData },
  { kind: 'sunburstRounded', label: 'Rounded Ring', group: 'sunburst', defaultTitle: 'Category Rings', defaultSeriesLabel: 'Value', color: '#0d9488', defaultData: sunburstRoundedData },
  { kind: 'sunburstFlavor', label: 'Multi-level', group: 'sunburst', defaultTitle: 'Flavor Lexicon', defaultSeriesLabel: 'Value', color: '#e11d48', defaultData: sunburstFlavorData },
  { kind: 'sunburstBooks', label: 'Radial Labels', group: 'sunburst', defaultTitle: 'Book Records', defaultSeriesLabel: 'Value', color: '#ea580c', defaultData: sunburstBooksData },
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -- src/lib/chartTypes.test.ts`

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/lib/canvasModel.ts src/lib/chartTypes.ts src/lib/chartTypes.test.ts
git commit -m "Add sunburst chart group kinds and sample data."
```

---

### Task 2: Settings registry for sunburst group

**Files:**
- Modify: `src/lib/chartSettings.ts`
- Modify: `src/lib/chartSettings.test.ts`

- [ ] **Step 1: Write the failing tests**

Update `src/lib/chartSettings.test.ts` tree/sunburst cases:

```ts
  it('tree charts expose value label font settings like bars', () => {
    for (const kind of [
      'treeLR',
      'treeRL',
      'treeTB',
      'treeBT',
      'radialTree',
      'treemap',
    ] as const) {
      // ... existing expectations unchanged
    }
  });

  it('sunburst charts expose value label settings without tree node fields', () => {
    for (const kind of [
      'sunburst',
      'sunburstRounded',
      'sunburstFlavor',
      'sunburstBooks',
    ] as const) {
      const s = getDefaultChartSettings(kind);
      expect(s.showLegend).toBe(false);
      expect(s.valueLabelStyle).toBeTruthy();
      const keys = settingsFieldsFor(kind).map((f) => f.key);
      expect(keys).toContain('showValueLabels');
      expect(keys).toContain('valueLabelStyle');
      expect(keys).not.toContain('treeNodeSize');
      expect(keys).not.toContain('treeNodeColor');
      expect(keys).not.toContain('treeLineColor');
    }
  });

  it('rounded sunburst defaults labels off; books use dark-friendly defaults', () => {
    expect(getDefaultChartSettings('sunburstRounded').showValueLabels).toBe(false);
    const books = getDefaultChartSettings('sunburstBooks');
    expect(books.backgroundColor).toBe('#1a1020');
    expect(books.valueLabelStyle?.color).toBe('#f8e7d8');
    expect(books.showValueLabels).toBe(true);
  });
```

Also update the existing loop that asserts treemap/sunburst lack node fields so it only lists `'treemap'` (sunburst covered above), or extend it to all sunburst kinds.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/lib/chartSettings.test.ts`

Expected: FAIL — missing kinds in `kindList` / wrong defaults.

- [ ] **Step 3: Wire settings**

In `buildDefaultsForKind`:

```ts
  if (group === 'tree' || group === 'sunburst') {
    base.showLegend = false;
    base.showValueLabels = true;
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (kind === 'sunburstRounded') {
    base.showValueLabels = false;
  }
  if (kind === 'sunburstBooks') {
    base.backgroundColor = '#1a1020';
    base.valueLabelStyle = {
      ...cloneStyle(DEFAULT_VALUE_LABEL_STYLE),
      color: '#f8e7d8',
    };
  }
```

In `buildFieldsForKind`, after the tree branch:

```ts
  if (getChartGroup(kind) === 'tree') {
    return isHierarchyTreeChart(kind) ? hierarchyTreeFields() : treeFields();
  }
  if (getChartGroup(kind) === 'sunburst') {
    return treeFields(); // same as treemap/sunburst today: appearance + value labels
  }
```

In `kindList`, after `'sunburst'`, insert:

```ts
  'sunburstRounded',
  'sunburstFlavor',
  'sunburstBooks',
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/lib/chartSettings.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/chartSettings.ts src/lib/chartSettings.test.ts
git commit -m "Register sunburst kinds in chart settings."
```

---

### Task 3: ECharts option presets

**Files:**
- Modify: `src/lib/chartOptions.ts`
- Modify: `src/lib/chartOptions.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/lib/chartOptions.test.ts`:

1. Extend the value-label loop to include the new kinds that show labels (`sunburst`, `sunburstFlavor`, `sunburstBooks`). Keep `sunburstRounded` out of that loop (labels default off).

2. Add:

```ts
  it('classic sunburst uses solid radius and radial labels', () => {
    const option = buildChartOption(chartElementFor(getChartTypeDef('sunburst')));
    const series = option.series as Array<{
      type?: string;
      radius?: [string | number, string | number];
      label?: { rotate?: string; show?: boolean };
      itemStyle?: { borderRadius?: number };
    }>;
    expect(series[0]?.type).toBe('sunburst');
    expect(series[0]?.radius?.[0]).toBe(0);
    expect(series[0]?.label?.rotate).toBe('radial');
  });

  it('rounded sunburst uses inner hole, large radius, and labels off by default', () => {
    const option = buildChartOption(chartElementFor(getChartTypeDef('sunburstRounded')));
    const series = option.series as Array<{
      radius?: [string | number, string | number];
      label?: { show?: boolean };
      itemStyle?: { borderRadius?: number; borderWidth?: number };
    }>;
    expect(series[0]?.radius?.[0]).not.toBe(0);
    expect(series[0]?.label?.show).toBe(false);
    expect((series[0]?.itemStyle?.borderRadius ?? 0) > 8).toBe(true);
  });

  it('flavor sunburst configures levels for inner/outer labels', () => {
    const option = buildChartOption(chartElementFor(getChartTypeDef('sunburstFlavor')));
    const series = option.series as Array<{
      levels?: Array<{ label?: { position?: string; rotate?: string | number } }>;
    }>;
    expect(Array.isArray(series[0]?.levels)).toBe(true);
    expect((series[0]?.levels?.length ?? 0) >= 2).toBe(true);
  });

  it('books sunburst leaves outer radius room and uses radial labels', () => {
    const option = buildChartOption(chartElementFor(getChartTypeDef('sunburstBooks')));
    const series = option.series as Array<{
      radius?: [string | number, string | number];
      label?: { rotate?: string; show?: boolean };
    }>;
    const outer = series[0]?.radius?.[1];
    expect(typeof outer === 'string' && outer.endsWith('%')).toBe(true);
    const outerPct = Number(String(outer).replace('%', ''));
    expect(outerPct).toBeLessThanOrEqual(75);
    expect(series[0]?.label?.rotate).toBe('radial');
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/lib/chartOptions.test.ts`

Expected: FAIL — new kinds not routed / presets missing.

- [ ] **Step 3: Extract and implement `buildSunburstOption`**

In `chartOptions.ts`:

1. Remove the `if (kind === 'sunburst') { ... }` block from `buildTreeOption` (treemap + node-link trees stay).
2. Add `buildSunburstOption(ctx)` that builds hierarchy the same way (`buildHierarchy` + single-root wrap as today).
3. Branch on `ctx.chart.chartType`:

```ts
function buildSunburstOption(ctx: BuildContext): EChartsOption {
  const kind = ctx.chart.chartType;
  const roots = buildHierarchy(ctx);
  const data: TreeNode[] =
    roots.length === 1 ? roots : [{ name: ctx.chart.seriesLabel || 'Root', children: roots }];
  const hierarchy = roots.length > 0 ? roots : data;
  const labelStyle = resolveValueLabelStyle(ctx, 8, 10);
  const showLabels = ctx.style.showValueLabels ?? true;
  const center: [string, string] = ['50%', ctx.showTitle ? '55%' : '50%'];

  const shared = {
    name: ctx.chart.seriesLabel,
    type: 'sunburst' as const,
    center,
    sort: undefined as undefined,
    data: hierarchy,
  };

  if (kind === 'sunburstRounded') {
    return {
      ...baseOption(ctx, true),
      tooltip: {},
      series: [
        {
          ...shared,
          radius: [ctx.compact ? '18%' : '20%', ctx.compact ? '85%' : '90%'],
          itemStyle: {
            borderRadius: px(ctx, 12),
            borderWidth: px(ctx, 4),
            borderColor: '#fff',
          },
          label: { show: showLabels, color: labelStyle.color, fontSize: labelStyle.fontSize },
        },
      ] as EChartsOption['series'],
    };
  }

  if (kind === 'sunburstFlavor') {
    return {
      ...baseOption(ctx, true),
      tooltip: {},
      series: [
        {
          ...shared,
          radius: [0, ctx.compact ? '90%' : '95%'],
          itemStyle: { borderWidth: px(ctx, 1), borderColor: '#fff' },
          label: {
            show: showLabels,
            color: labelStyle.color,
            fontSize: labelStyle.fontSize,
            ...(labelStyle.fontFamily ? { fontFamily: labelStyle.fontFamily } : {}),
          },
          levels: [
            {},
            {
              r0: '0%',
              r: '18%',
              label: { rotate: 0 },
              itemStyle: { borderWidth: 2 },
            },
            {
              r0: '18%',
              r: '45%',
              label: { align: 'right' },
            },
            {
              r0: '45%',
              r: '70%',
              label: { position: 'outside', padding: 3, silent: false },
            },
          ],
        },
      ] as EChartsOption['series'],
    };
  }

  if (kind === 'sunburstBooks') {
    return {
      ...baseOption(ctx, true),
      tooltip: {},
      series: [
        {
          ...shared,
          radius: [0, ctx.compact ? '62%' : '68%'],
          itemStyle: { borderWidth: px(ctx, 1), borderColor: '#2a1a28' },
          label: {
            show: showLabels,
            rotate: 'radial' as const,
            color: labelStyle.color,
            fontSize: labelStyle.fontSize,
            ...(labelStyle.fontFamily ? { fontFamily: labelStyle.fontFamily } : {}),
            minAngle: 4,
          },
          color: ['#9f1239', '#be123c', '#e11d48', '#f43f5e', '#fb7185', '#ea580c', '#f97316'],
        },
      ] as EChartsOption['series'],
    };
  }

  // Classic (default `sunburst`)
  return {
    ...baseOption(ctx, true),
    tooltip: {},
    series: [
      {
        ...shared,
        radius: [0, ctx.compact ? '80%' : '85%'],
        itemStyle: {
          borderRadius: px(ctx, 4),
          borderWidth: px(ctx, 2),
          borderColor: '#fff',
        },
        label: {
          show: showLabels,
          color: labelStyle.color,
          fontSize: labelStyle.fontSize,
          ...(labelStyle.fontFamily ? { fontFamily: labelStyle.fontFamily } : {}),
          rotate: 'radial' as const,
        },
      },
    ] as EChartsOption['series'],
  };
}
```

4. In `buildChartOption` dispatcher, after the tree branch:

```ts
  if (group === 'tree') {
    return buildTreeOption(ctx);
  }
  if (group === 'sunburst') {
    return buildSunburstOption(ctx);
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/lib/chartOptions.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/chartOptions.ts src/lib/chartOptions.test.ts
git commit -m "Add sunburst option presets for four chart kinds."
```

---

### Task 4: Insert-panel preview SVGs

**Files:**
- Modify: `scripts/generate-chart-previews.mjs`
- Generate: `public/chart-previews/sunburst.svg` (may refresh), `sunburstRounded.svg`, `sunburstFlavor.svg`, `sunburstBooks.svg`

- [ ] **Step 1: Add preview factories**

Keep existing `sunburst` tile (classic rings). Add three variants near it using existing helpers (`donutSlice`, `circle`, colors `B/P/O/Y/G/R`):

```js
  sunburstRounded: () =>
    svg(
      donutSlice(32, 24, 22, 10, 8, 70, B) +
        donutSlice(32, 24, 22, 10, 78, 140, P) +
        donutSlice(32, 24, 22, 10, 148, 220, O) +
        donutSlice(32, 24, 22, 10, 228, 300, Y) +
        donutSlice(32, 24, 22, 10, 308, 352, G) +
        donutSlice(32, 24, 14, 7, 20, 100, B) +
        donutSlice(32, 24, 14, 7, 120, 200, P) +
        donutSlice(32, 24, 14, 7, 220, 320, O) +
        circle(32, 24, 6, '#fff'),
    ),

  sunburstFlavor: () =>
    svg(
      donutSlice(32, 24, 22, 8, 0, 60, R) +
        donutSlice(32, 24, 22, 8, 60, 120, O) +
        donutSlice(32, 24, 22, 8, 120, 180, Y) +
        donutSlice(32, 24, 22, 8, 180, 240, G) +
        donutSlice(32, 24, 22, 8, 240, 300, B) +
        donutSlice(32, 24, 22, 8, 300, 360, P) +
        donutSlice(32, 24, 12, 5, 0, 120, R) +
        donutSlice(32, 24, 12, 5, 120, 240, Y) +
        donutSlice(32, 24, 12, 5, 240, 360, B) +
        circle(32, 24, 4, '#fff'),
    ),

  sunburstBooks: () =>
    svg(
      `<rect x="0" y="0" width="64" height="48" fill="#1a1020"/>` +
        donutSlice(32, 24, 16, 6, 0, 80, '#9f1239') +
        donutSlice(32, 24, 16, 6, 80, 160, '#e11d48') +
        donutSlice(32, 24, 16, 6, 160, 240, '#ea580c') +
        donutSlice(32, 24, 16, 6, 240, 320, '#fb7185') +
        donutSlice(32, 24, 16, 6, 320, 360, '#be123c') +
        // short radial tick marks suggesting outer labels
        `<line x1="48" y1="24" x2="58" y2="24" stroke="#f8e7d8" stroke-width="1"/>` +
        `<line x1="32" y1="8" x2="32" y2="2" stroke="#f8e7d8" stroke-width="1"/>` +
        `<line x1="16" y1="24" x2="6" y2="24" stroke="#f8e7d8" stroke-width="1"/>` +
        circle(32, 24, 4, '#1a1020'),
    ),
```

If `svg()` already wraps a full `<svg>` with white background, for `sunburstBooks` either pass a dark background via the helper or draw the dark rect first so the tile reads dark in the insert panel. Prefer matching how other previews use `svg()` — if the helper forces white, omit the rect and use warm slices only (still visually distinct).

- [ ] **Step 2: Generate files**

Run: `node scripts/generate-chart-previews.mjs`

Expected: console lists `sunburstRounded`, `sunburstFlavor`, `sunburstBooks` among written kinds; files exist under `public/chart-previews/`.

- [ ] **Step 3: Commit**

```bash
git add scripts/generate-chart-previews.mjs public/chart-previews/sunburst.svg public/chart-previews/sunburstRounded.svg public/chart-previews/sunburstFlavor.svg public/chart-previews/sunburstBooks.svg
git commit -m "Add sunburst insert-panel preview tiles."
```

---

### Task 5: Full suite smoke + acceptance check

**Files:** none new (fix any TypeScript errors surfaced)

- [ ] **Step 1: Run full unit tests**

Run: `npm test`

Expected: PASS (fix any remaining exhaustive `ChartKind` switches if the compiler/tests complain — typically `kindList` + `ChartKind` union already cover registry).

- [ ] **Step 2: Manual acceptance checklist**

1. Dev app insert panel → **Sunburst** group shows four tiles.
2. **Tree** group no longer lists Classic sunburst.
3. Insert each kind; visuals approximate Classic / Rounded Ring / Multi-level / Radial Labels.
4. An existing element with `chartType: 'sunburst'` still renders (Classic preset).

- [ ] **Step 3: Commit only if Step 1 required fixes**

```bash
git add -A
git commit -m "Fix remaining sunburst group wiring."
```

(Skip commit if working tree clean.)

---

## Spec coverage (self-review)

| Spec requirement | Task |
| --- | --- |
| New `sunburst` group | Task 1 |
| Move Classic `sunburst`, keep kind id | Task 1 |
| Three new kinds + labels | Task 1 |
| Independent defaultData | Task 1 |
| Option presets (radius/labels/levels/palette) | Task 3 |
| Settings reuse, no variant picker | Task 2 |
| Previews | Task 4 |
| treemap stays in tree | Task 1 |
| No star icons | Task 3 (books labels only) |
| Acceptance | Task 5 |

## Placeholder / consistency check

- Kind ids locked: `sunburst`, `sunburstRounded`, `sunburstFlavor`, `sunburstBooks`
- Helper name locked: `isSunburstChart`
- Books dark background hex locked: `#1a1020` / label `#f8e7d8`
- No TBD steps
