# Waterfall Bar Chart Design

**Date:** 2026-07-17  
**Author:** Mike  
**Status:** Approved for planning

## Problem

The bar group supports basic, grouped, stacked, percent-stacked, category, and diverging bars, but not a classic waterfall (decomposition) chart. Users need the ECharts-style waterfall: a Total column plus floating segment bars that step down (or up) to show how the total breaks into parts.

## Goals

1. Add vertical `waterfall` and horizontal `horizontalWaterfall` kinds under the `bar` group
2. Match the ECharts “Living Expenses” waterfall pattern (transparent placeholder + visible stacked bar)
3. Let users enter Total manually in the data table (no auto-sum)
4. Provide a setting to place Total on the left or right (horizontal: category-axis start/end)
5. Ship default sample data aligned with the ECharts example

## Non-Goals

- Increase/decrease bridge waterfall with signed deltas and connector lines
- Auto-computing or correcting Total from parts
- Negative-value styling as a first-class mode
- A single kind with orientation toggle (inconsistent with existing `*HorizontalBar` kinds)
- Extending stacked-bar with a `waterfallMode` flag

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Approach | Dedicated kinds + `buildWaterfallOption` |
| Kinds | `waterfall`, `horizontalWaterfall` |
| Data | Single series; user-authored Total row |
| Total position | `waterfallTotalPosition: 'left' \| 'right'` (default `'left'`) |
| Total identity | Label match `Total` / `合计` / `总计` (case-insensitive); else first row for left, last for right |
| Multi-series | Use first series only |
| Data table order | Unchanged; reorder only at render time |
| Mismatch Total vs parts sum | Render as-is; do not fix or warn |
| Legend | Off by default |

## Types & registry

```ts
// ChartKind additions (bar section)
| 'waterfall'
| 'horizontalWaterfall'
```

| kind | Label | Group | Default title |
| --- | --- | --- | --- |
| `waterfall` | Waterfall | `bar` | Living Expenses |
| `horizontalWaterfall` | H-Waterfall | `bar` | Living Expenses |

Default sample data (shared):

```ts
singleSeries(
  'Amount',
  [2900, 1200, 300, 200, 900, 300],
  ['Total', 'Rent', 'Utilities', 'Transportation', 'Meals', 'Other'],
)
```

Helpers:

- `isBarLikeChart` — already true via `group === 'bar'`
- Wire both kinds into `kindList`, option dispatch, settings registry, and any exhaustive kind switches / preview generators

## Settings

| Key | Type | Default | UI |
| --- | --- | --- | --- |
| `waterfallTotalPosition` | `'left' \| 'right'` | `'left'` | Inspector select: “Total on left” / “Total on right” |

Semantics:

- Vertical: left/right on the category (x) axis
- Horizontal: start/end on the category (y) axis (same setting values)

Other inspector fields: same bar chrome as stacked-style bars (title, value labels + style, axes, bar width). No legend toggle in the primary path (legend stays off). No head border-radius (stacked look).

Kind switch:

- Into waterfall: keep single-series data; Total resolved by label or position fallback
- Between `waterfall` ↔ `horizontalWaterfall`: keep data and `waterfallTotalPosition`
- Leaving waterfall: drop waterfall-only settings like other kind-specific keys

## Rendering algorithm

Dedicated `buildWaterfallOption(ctx)` (not a mode on `buildBarOption`).

1. Take `labels` + first series values
2. Resolve Total index by label; if missing, use `0` when position is `left`, else `n - 1`
3. Build display order:
   - `left` → `[Total, ...other categories in original relative order]`
   - `right` → `[...other categories in original relative order, Total]`
4. Compute placeholder array for display order:
   - **left (decomposition):** `placeholder[0] = 0`; for each following item `i`, `placeholder[i] = sum(values[i+1..end])` (parts only; Total is index 0)
   - **right (build-up):** for each part at index `i`, `placeholder[i] = sum(values[0..i-1])`; Total’s placeholder = `0`
5. Emit two stacked bar series (`stack: 'Total'`):
   - Placeholder: transparent fill/border, no label, excluded from tooltip
   - Values: visible bars, inside labels when `showValueLabels`, white label color on stack
6. Tooltip: axis trigger; show only the visible series value (and category)
7. Axes: same horizontal/vertical swap pattern as other bar kinds

## Touchpoints

- `src/lib/canvasModel.ts` — `ChartKind`
- `src/lib/chartTypes.ts` — defs + sample data
- `src/lib/chartSettings.ts` — defaults, fields, `kindList`
- `src/components/canvas/ChartSettingsFields.tsx` — select UI for `waterfallTotalPosition`
- `src/lib/chartOptions.ts` — `buildWaterfallOption` + dispatch
- `scripts/generate-chart-previews.mjs` + `public/chart-previews/` — if previews are generated per kind
- Tests: `chartOptions`, `chartSettings`, `chartTypes` as applicable

## Acceptance

1. Insert panel Bar group shows **Waterfall** and **H-Waterfall** tiles with the living-expenses sample
2. Vertical chart matches ECharts placeholder-stack look (Total full column + floating parts)
3. Switching Total left/right reorders categories in the chart only; data table order stays put
4. Horizontal variant uses the same data/settings with swapped axes
5. Total labels `Total` / `合计` / `总计` are recognized; otherwise position fallback applies
6. Unit tests cover left/right placeholder math and option shape (stack + transparent series)

## Open questions

None — locked in brainstorming (2026-07-17).
