# Chart Kind Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace flat `chartStyle` with per-`ChartKind` settings + field schemas (inspector vs modal placement), starting with Basic/Horizontal Bar behavior, migrating every chart kind so there is no dual model.

**Architecture:** New `src/lib/chartSettings.ts` owns shared text-style types, per-kind defaults, field defs (`placement: 'inspector' | 'modal'`), resolve/migrate helpers. `ChartElement.chartSettings` stores the resolved object for the current `chartType`. `ChartSettingsFields` becomes schema-driven. `buildChartOption` reads only resolved settings. Document load migrates legacy `chartStyle` once inside `normalizeCanvasDocument`.

**Tech Stack:** React 19, TypeScript, ECharts 6, Vitest, existing `FontFamilyPicker` / `ColorPickerPopover`.

## Global Constraints

- Author name in new file headers: Mike
- No dual persistence: after migrate, drop `chartStyle` from saved elements
- Basic Bar (`bar`) / Horizontal Bar (`horizontalBar`): never show legend; never stack
- Basic Bar defaults: `showValueLabels=true`, `showXAxis=true`, `showYAxis=false`, `showGridLines=false`
- Horizontal Bar defaults: `showValueLabels=true`, `showXAxis=false`, `showYAxis=true`, `showGridLines=false`
- Style controls only in Properties (`inspector`); modal only data-binding fields (`labelSeriesIndex` / `valueSeriesIndex` where applicable)
- Typography targets: value labels + X/Y **tick** labels (not axis title `name`)
- Bar-like kinds get `barBorderRadius` + three text styles; font/size/color UI for those
- Do not commit unless the user explicitly asks during execution

---

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/chartSettings.ts` | Types, defaults, field schemas, resolve/migrate/switch helpers |
| `src/lib/chartSettings.test.ts` | Defaults, migrate, bar force-rules |
| `src/lib/canvasModel.ts` | `chartSettings` on element; remove `ChartStyleOptions`; migrate in normalize |
| `src/lib/chartOptions.ts` | Read settings; apply text styles + border radius; bar force legend/stack off |
| `src/lib/chartOptions.test.ts` | Update to `chartSettings`; add bar default assertions |
| `src/components/canvas/ChartSettingsFields.tsx` | Schema-driven inspector/modal rendering |
| `src/components/canvas/ChartSettingsFields.module.css` | Text-style row layout if needed |
| `src/components/canvas/ElementInspector.tsx` | Patch `chartSettings` |
| `src/components/canvas/ChartDataTableModal.tsx` | Patch `chartSettings` |
| `src/components/canvas/CanvasElementView.tsx` | Pass settings through if needed |
| `src/components/EChartPreview.tsx` | Drop `chartStyle` references |
| `src/lib/canvasExport.ts` | Any `chartStyle` → `chartSettings` |

---

### Task 1: Core `chartSettings` module (types + bar defaults + migrate)

**Files:**
- Create: `src/lib/chartSettings.ts`
- Create: `src/lib/chartSettings.test.ts`

**Interfaces:**
- Produces: `ChartTextStyle`, `ChartSettings` (union/record of kind settings), `getDefaultChartSettings(kind)`, `migrateChartSettings(kind, legacyStyle?, existing?)`, `resolveChartSettings(chart)`, `settingsFieldsFor(kind)`, `ChartSettingsFieldDef`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from 'vitest';
import {
  getDefaultChartSettings,
  migrateChartSettings,
  resolveChartSettings,
} from './chartSettings';
import type { ChartElement } from './canvasModel';

describe('chartSettings bar defaults', () => {
  it('basic bar defaults', () => {
    const s = getDefaultChartSettings('bar');
    expect(s.showValueLabels).toBe(true);
    expect(s.showXAxis).toBe(true);
    expect(s.showYAxis).toBe(false);
    expect(s.showGridLines).toBe(false);
    expect(s.barBorderRadius).toBe(6);
    expect(s.showLegend).toBe(false);
    expect(s.stacked).toBe(false);
  });

  it('horizontal bar defaults', () => {
    const s = getDefaultChartSettings('horizontalBar');
    expect(s.showValueLabels).toBe(true);
    expect(s.showXAxis).toBe(false);
    expect(s.showYAxis).toBe(true);
    expect(s.showGridLines).toBe(false);
    expect(s.showLegend).toBe(false);
    expect(s.stacked).toBe(false);
  });

  it('migrate forces bar legend/stack off', () => {
    const s = migrateChartSettings('bar', {
      showLegend: true,
      stacked: true,
      showValueLabels: false,
    });
    expect(s.showLegend).toBe(false);
    expect(s.stacked).toBe(false);
  });

  it('resolveChartSettings uses chartSettings when present', () => {
    const chart = {
      chartType: 'bar',
      chartSettings: getDefaultChartSettings('bar'),
    } as ChartElement;
    expect(resolveChartSettings(chart).showYAxis).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/chartSettings.test.ts`  
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `chartSettings.ts` (minimal for bar + horizontalBar + generic fallback)**

Implement at least:

```ts
/** @author Mike */
import type { ChartElement, ChartKind } from './canvasModel';
import { CANVAS_BODY_FONT_FAMILY } from './fonts';

export type ChartTextStyle = {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
};

export type ChartSettingsFieldPlacement = 'inspector' | 'modal';

export type ChartSettingsFieldDef = {
  key: string;
  label: string;
  control: 'toggle' | 'number' | 'color' | 'textStyle' | 'select';
  placement: ChartSettingsFieldPlacement;
  /** When set, field reads/writes ChartElement instead of chartSettings */
  elementKey?: 'labelSeriesIndex' | 'valueSeriesIndex' | 'title' | 'mapScope';
  visibleWhen?: { key: string; equals: unknown };
};

/** Flat settings bag used at runtime for every kind (kind-specific keys optional). */
export type ChartSettings = {
  backgroundColor?: string;
  showTitle?: boolean;
  showLegend?: boolean;
  showXAxis?: boolean;
  showYAxis?: boolean;
  showGridLines?: boolean;
  showValueLabels?: boolean;
  smooth?: boolean;
  stacked?: boolean;
  barWidth?: number;
  barBorderRadius?: number;
  lineWidth?: number;
  showVisualMap?: boolean;
  visualMapOrient?: 'horizontal' | 'vertical';
  valueLabelStyle?: ChartTextStyle;
  xAxisLabelStyle?: ChartTextStyle;
  yAxisLabelStyle?: ChartTextStyle;
};

export const DEFAULT_AXIS_LABEL_STYLE: ChartTextStyle = {
  fontFamily: CANVAS_BODY_FONT_FAMILY,
  fontSize: 11,
  color: '#748094',
};

export const DEFAULT_VALUE_LABEL_STYLE: ChartTextStyle = {
  fontFamily: CANVAS_BODY_FONT_FAMILY,
  fontSize: 11,
  color: '#425166',
};

function barLikeTextDefaults(): Pick<
  ChartSettings,
  'valueLabelStyle' | 'xAxisLabelStyle' | 'yAxisLabelStyle' | 'barBorderRadius' | 'barWidth'
> {
  return {
    barWidth: 18,
    barBorderRadius: 6,
    valueLabelStyle: { ...DEFAULT_VALUE_LABEL_STYLE },
    xAxisLabelStyle: { ...DEFAULT_AXIS_LABEL_STYLE },
    yAxisLabelStyle: { ...DEFAULT_AXIS_LABEL_STYLE },
  };
}

export function getDefaultChartSettings(kind: ChartKind): ChartSettings {
  if (kind === 'bar') {
    return {
      showTitle: true,
      showLegend: false,
      stacked: false,
      showValueLabels: true,
      showXAxis: true,
      showYAxis: false,
      showGridLines: false,
      ...barLikeTextDefaults(),
    };
  }
  if (kind === 'horizontalBar') {
    return {
      showTitle: true,
      showLegend: false,
      stacked: false,
      showValueLabels: true,
      showXAxis: false,
      showYAxis: true,
      showGridLines: false,
      ...barLikeTextDefaults(),
    };
  }
  // Temporary fallback for other kinds — Task 2 replaces with full registry
  return {
    showTitle: true,
    showLegend: true,
    showValueLabels: false,
    showXAxis: true,
    showYAxis: true,
    showGridLines: true,
  };
}

/** Legacy flat style from older documents */
export type LegacyChartStyle = {
  showTitle?: boolean;
  showLegend?: boolean;
  showAxis?: boolean;
  showXAxis?: boolean;
  showYAxis?: boolean;
  showGridLines?: boolean;
  showValueLabels?: boolean;
  smooth?: boolean;
  stacked?: boolean;
  barWidth?: number;
  lineWidth?: number;
  showVisualMap?: boolean;
  visualMapOrient?: 'horizontal' | 'vertical';
  backgroundColor?: string;
};

export function migrateChartSettings(
  kind: ChartKind,
  legacy?: LegacyChartStyle | null,
  existing?: ChartSettings | null,
): ChartSettings {
  const defaults = getDefaultChartSettings(kind);
  const fromLegacy: ChartSettings = legacy
    ? {
        backgroundColor: legacy.backgroundColor,
        showTitle: legacy.showTitle,
        showLegend: legacy.showLegend,
        showXAxis: legacy.showXAxis ?? legacy.showAxis,
        showYAxis: legacy.showYAxis ?? legacy.showAxis,
        showGridLines: legacy.showGridLines,
        showValueLabels: legacy.showValueLabels,
        smooth: legacy.smooth,
        stacked: legacy.stacked,
        barWidth: legacy.barWidth,
        lineWidth: legacy.lineWidth,
        showVisualMap: legacy.showVisualMap,
        visualMapOrient: legacy.visualMapOrient,
      }
    : {};
  const merged = { ...defaults, ...fromLegacy, ...existing };
  if (kind === 'bar' || kind === 'horizontalBar') {
    merged.showLegend = false;
    merged.stacked = false;
  }
  return merged;
}

export function resolveChartSettings(chart: ChartElement): ChartSettings {
  return migrateChartSettings(
    chart.chartType,
    (chart as { chartStyle?: LegacyChartStyle }).chartStyle,
    chart.chartSettings,
  );
}

export function settingsFieldsFor(kind: ChartKind): ChartSettingsFieldDef[] {
  if (kind === 'bar' || kind === 'horizontalBar') {
    return [
      { key: 'backgroundColor', label: 'Background', control: 'color', placement: 'inspector' },
      { key: 'showTitle', label: 'Show title', control: 'toggle', placement: 'inspector' },
      { key: 'title', label: 'Title', control: 'select', placement: 'inspector', elementKey: 'title', visibleWhen: { key: 'showTitle', equals: true } },
      { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
      { key: 'valueLabelStyle', label: 'Value labels', control: 'textStyle', placement: 'inspector', visibleWhen: { key: 'showValueLabels', equals: true } },
      { key: 'showXAxis', label: 'Show X axis', control: 'toggle', placement: 'inspector' },
      { key: 'xAxisLabelStyle', label: 'X axis labels', control: 'textStyle', placement: 'inspector', visibleWhen: { key: 'showXAxis', equals: true } },
      { key: 'showYAxis', label: 'Show Y axis', control: 'toggle', placement: 'inspector' },
      { key: 'yAxisLabelStyle', label: 'Y axis labels', control: 'textStyle', placement: 'inspector', visibleWhen: { key: 'showYAxis', equals: true } },
      { key: 'showGridLines', label: 'Show grid lines', control: 'toggle', placement: 'inspector' },
      { key: 'barWidth', label: 'Bar Width (px)', control: 'number', placement: 'inspector' },
      { key: 'barBorderRadius', label: 'Bar head radius', control: 'number', placement: 'inspector' },
      { key: 'labelSeriesIndex', label: 'Labels — axis names', control: 'select', placement: 'modal', elementKey: 'labelSeriesIndex' },
    ];
  }
  return [];
}

export function switchChartSettings(
  previousKind: ChartKind,
  nextKind: ChartKind,
  previous: ChartSettings,
): ChartSettings {
  const next = getDefaultChartSettings(nextKind);
  return {
    ...next,
    backgroundColor: previous.backgroundColor,
    showTitle: previous.showTitle,
  };
}
```

Note: `title` field uses a text input in UI (Task 5), not a real select — keep `elementKey: 'title'` and render input when `elementKey === 'title'`.

- [ ] **Step 4: Run tests — expect PASS**

Run: `npm test -- src/lib/chartSettings.test.ts`

- [ ] **Step 5: Commit only if user asks**

---

### Task 2: Full per-kind defaults + field schemas for every `ChartKind`

**Files:**
- Modify: `src/lib/chartSettings.ts`
- Modify: `src/lib/chartSettings.test.ts`

**Interfaces:**
- Consumes: Task 1 APIs
- Produces: `getDefaultChartSettings` / `settingsFieldsFor` cover **every** entry in `CHART_KINDS`

- [ ] **Step 1: Add test that every kind has defaults + at least inspector background/title fields**

```ts
import { CHART_KINDS } from './chartTypes';

it.each(CHART_KINDS)('defines defaults and fields for %s', (kind) => {
  const defaults = getDefaultChartSettings(kind);
  expect(defaults).toBeTruthy();
  const fields = settingsFieldsFor(kind);
  expect(fields.some((f) => f.placement === 'inspector')).toBe(true);
});
```

- [ ] **Step 2: Run — expect FAIL for kinds still on empty `settingsFieldsFor`**

- [ ] **Step 3: Implement full registry**

Port current UI behavior into defaults/fields by family:

| Family | Inspector fields (beyond background / showTitle / title) | Modal | Defaults notes |
| --- | --- | --- | --- |
| `bar` / `horizontalBar` | Task 1 list (no legend, no stacked) | labelSeriesIndex | Spec defaults |
| Other bar-group + `pictorialBar` | legend, valueLabels, X/Y, grid, barWidth, barBorderRadius, 3× textStyle; stacked **only** if kind is `bar`/`horizontalBar` historically — for dedicated stacked kinds omit stacked toggle | labelSeriesIndex | Keep prior effective defaults: legend auto via `showLegend` default `true` when multi-series kinds; valueLabels: horizontal kinds true else false; axes true; grid true; include text styles + radius |
| line-group | legend, valueLabels, X/Y, grid, lineWidth, smooth; no bar radius | labelSeriesIndex | smooth true; lineWidth 3 |
| pie-group / funnel / gauge* | legend, valueLabels | labelSeriesIndex + valueSeriesIndex | showValueLabels true |
| scatter-group | legend, valueLabels, X/Y, grid, lineWidth (fit lines) | labelSeriesIndex | cartesian defaults |
| heatmap (cartesian) | X/Y, grid | labelSeriesIndex | |
| calendar heatmaps | valueLabels as applicable | labelSeriesIndex | |
| graph / sankey / tree* | legend / valueLabels where current UI showed them | labelSeriesIndex (+ valueSeriesIndex if single-value) | Match current `ChartSettingsFields` visibility via `isCartesian` / `isBarLike` / `isLineLike` / `isMap` / `isSingleValue` helpers |
| map-group | mapScope + country; area map: showVisualMap, visualMapOrient | labelSeriesIndex + valueSeriesIndex if needed | showVisualMap true, orient horizontal |
| candlestick / radar / pictorialBar | match cartesian / single-value rules above | as applicable | |

Implementation approach inside `chartSettings.ts`:

```ts
const registry: Record<ChartKind, { defaults: ChartSettings; fields: ChartSettingsFieldDef[] }> = {
  bar: { defaults: /* Task 1 */, fields: /* Task 1 */ },
  horizontalBar: { /* ... */ },
  // ... every kind
};

export function getDefaultChartSettings(kind: ChartKind): ChartSettings {
  return structuredClone(registry[kind].defaults);
}

export function settingsFieldsFor(kind: ChartKind): ChartSettingsFieldDef[] {
  return registry[kind].fields;
}
```

Use small field-array builders to avoid duplication:

```ts
function inspectorAppearance(): ChartSettingsFieldDef[] { /* background, showTitle, title */ }
function inspectorCartesianAxes(opts?: { includeTextStyles?: boolean }): ChartSettingsFieldDef[] { /* ... */ }
function inspectorBarChrome(): ChartSettingsFieldDef[] { /* barWidth, barBorderRadius, text styles */ }
function modalLabelSeries(): ChartSettingsFieldDef[] { /* labelSeriesIndex */ }
function modalValueSeries(): ChartSettingsFieldDef[] { /* valueSeriesIndex */ }
```

For non-basic bar kinds, **keep** Show legend / Stacked only where the old UI showed them (`stacked` only for kinds that used the toggle — historically `bar` | `horizontalBar`; dedicated stacked kinds do **not** get a stacked toggle).

- [ ] **Step 4: Run `npm test -- src/lib/chartSettings.test.ts` — PASS**

---

### Task 3: Wire `ChartElement` + document normalize (delete dual model)

**Files:**
- Modify: `src/lib/canvasModel.ts`
- Modify: `src/lib/chartSettings.ts` if `ChartElement` import cycle — prefer `chartSettings` importing types from `canvasModel`, and migrate helper used by normalize

**Interfaces:**
- Consumes: `migrateChartSettings`, `getDefaultChartSettings`
- Produces: `ChartElement.chartSettings: ChartSettings` (required on create; optional on load until normalize)

- [ ] **Step 1: Update types in `canvasModel.ts`**

```ts
import type { ChartSettings } from './chartSettings';
// remove ChartStyleOptions type entirely

export type ChartElement = CanvasElementBase & {
  type: 'chart';
  chartType: ChartKind;
  title: string;
  seriesLabel: string;
  palette: string[];
  data: ChartData;
  valueSeriesIndex?: number;
  labelSeriesIndex?: number | null;
  chartSettings?: ChartSettings;
  /** @deprecated load-only; stripped by normalizeCanvasDocument */
  chartStyle?: Record<string, unknown>;
  mapScope?: MapScope;
};

// CanvasElementPatch: replace chartStyle with chartSettings
```

Avoid circular import: keep `LegacyChartStyle` in `chartSettings.ts`; `canvasModel` only imports `ChartSettings` type (`import type`).

- [ ] **Step 2: Migrate in `normalizeCanvasDocument`**

Walk every slide element; for `type === 'chart'`:

```ts
chartSettings: migrateChartSettings(
  el.chartType,
  el.chartStyle as LegacyChartStyle | undefined,
  el.chartSettings,
),
// omit chartStyle from returned element
```

- [ ] **Step 3: Update `createDefaultChartElement`**

```ts
chartSettings: getDefaultChartSettings('bar'),
// remove chartStyle: { showTitle: false, ... }
```

If product still wants insert defaults `showTitle: false`, set that on the returned `chartSettings` after `getDefaultChartSettings('bar')` (override only those keys). Match previous insert behavior unless it conflicts with the new bar axis defaults — **prefer new bar axis/value/grid defaults** from the spec; only preserve `showTitle: false` if that was intentional for blank canvas inserts (check call sites; keep `showTitle: false` on create if existing tests/UI expect it).

- [ ] **Step 4: Run `npm test -- src/lib/chartSettings.test.ts` and a quick `npm test -- src/lib/chartOptions.test.ts` (may still fail until Task 4)**

---

### Task 4: `buildChartOption` reads `resolveChartSettings`

**Files:**
- Modify: `src/lib/chartOptions.ts`
- Modify: `src/lib/chartOptions.test.ts`

**Interfaces:**
- Consumes: `resolveChartSettings`, `ChartTextStyle`
- Produces: ECharts options respecting bar force-rules + text styles + `barBorderRadius`

- [ ] **Step 1: Write/adjust failing tests**

```ts
it('basic bar defaults: value labels on, y axis off, grid off, no legend', () => {
  const def = getChartTypeDef('bar');
  const element = chartElementFor(def);
  element.chartSettings = getDefaultChartSettings('bar');
  const option = buildChartOption(element);
  expect(option.legend).toBeUndefined();
  const yAxis = option.yAxis as { show?: boolean };
  const xAxis = option.xAxis as { show?: boolean };
  expect(xAxis.show).toBe(true);
  expect(yAxis.show).toBe(false);
  const series = option.series as Array<{ label?: { show?: boolean }; itemStyle?: { borderRadius?: number | number[] } }>;
  expect(series[0]?.label?.show).toBe(true);
});

it('horizontal bar defaults: x off y on', () => {
  const element = chartElementFor(getChartTypeDef('horizontalBar'));
  element.chartSettings = getDefaultChartSettings('horizontalBar');
  const option = buildChartOption(element);
  expect((option.xAxis as { show?: boolean }).show).toBe(false);
  expect((option.yAxis as { show?: boolean }).show).toBe(true);
});

it('applies custom value label color and bar head radius', () => {
  const element = chartElementFor(getChartTypeDef('bar'));
  element.chartSettings = {
    ...getDefaultChartSettings('bar'),
    valueLabelStyle: { color: '#ff0000', fontSize: 14 },
    barBorderRadius: 10,
  };
  const option = buildChartOption(element);
  const series = option.series as Array<{
    label?: { color?: string; fontSize?: number };
    itemStyle?: { borderRadius?: number | number[] };
  }>;
  expect(series[0]?.label?.color).toBe('#ff0000');
  expect(series[0]?.itemStyle?.borderRadius).toEqual([10, 10, 2, 2]); // vertical head
});
```

Replace all `element.chartStyle = ...` in this file with `chartSettings`.

- [ ] **Step 2: Run tests — expect FAIL on new assertions**

- [ ] **Step 3: Implement in `chartOptions.ts`**

In `buildChartOption`:

```ts
const style = resolveChartSettings(chart);
```

In `BuildContext`, keep `style: ChartSettings`.

For `bar` / `horizontalBar` inside `buildBarOption`:

```ts
const showLegend = false;
const stack = undefined; // ignore style.stacked
const showLabels = style.showValueLabels ?? true;
```

Apply text styles:

```ts
function textStyleFrom(style: ChartTextStyle | undefined, fallback: { color: string; fontSize: number }) {
  return {
    color: style?.color ?? fallback.color,
    fontSize: style?.fontSize ?? fallback.fontSize,
    fontFamily: style?.fontFamily,
  };
}
```

- `categoryAxis` / `valueAxis`: merge `xAxisLabelStyle` / `yAxisLabelStyle` into `axisLabel` based on which axis is category vs value (for horizontal, X is value → use `xAxisLabelStyle` on the value axis shown as xAxis).
- Value label `label:` block: use `valueLabelStyle`.
- `borderRadius`: use `style.barBorderRadius ?? 6` instead of hardcoded `6`; keep orientation pattern:
  - vertical: `[r, r, 2, 2]` (or `[r,r,px(2),px(2)]` with scale)
  - horizontal: `[0, r, r, 0]`
  - stacked: `0`

Show grid: `style.showGridLines ?? defaults` — for basic/horizontal defaults false via settings.

- [ ] **Step 4: Run `npm test -- src/lib/chartOptions.test.ts` — PASS**

---

### Task 5: Schema-driven `ChartSettingsFields`

**Files:**
- Modify: `src/components/canvas/ChartSettingsFields.tsx`
- Modify: `src/components/canvas/ChartSettingsFields.module.css` (add `.textStyleRow` if needed)
- Modify: `src/components/canvas/ElementInspector.tsx`
- Modify: `src/components/canvas/ChartDataTableModal.tsx`

**Interfaces:**
- Consumes: `settingsFieldsFor`, `ChartSettings`, `resolveChartSettings`
- Produces: `onChange` patches `{ chartSettings?, title?, labelSeriesIndex?, valueSeriesIndex?, mapScope? }`

- [ ] **Step 1: Change props to take `chartSettings: ChartSettings` instead of `chartStyle`**

```ts
export type ChartSettingsPatch = {
  title?: string;
  chartSettings?: ChartSettings;
  labelSeriesIndex?: number | null;
  valueSeriesIndex?: number;
  mapScope?: MapScope;
};
```

- [ ] **Step 2: Render by schema**

```ts
const fields = settingsFieldsFor(chartType).filter((f) =>
  variant === 'inspector'
    ? f.placement === 'inspector'
    : f.placement === 'modal',
);

function isVisible(field: ChartSettingsFieldDef): boolean {
  if (!field.visibleWhen) return true;
  const current = chartSettings[field.visibleWhen.key as keyof ChartSettings];
  return current === field.visibleWhen.equals;
}
```

Controls:
- `toggle` → checkbox writing `chartSettings`
- `number` → number input (`barWidth`, `barBorderRadius`, `lineWidth`)
- `color` → `ColorPickerPopover` for `backgroundColor` (allowClear + allowGradient as today)
- `textStyle` → row: `FontFamilyPicker` + number fontSize + `ColorPickerPopover`
- `elementKey: 'title'` → text input → `onChange({ title })`
- `elementKey: 'labelSeriesIndex' | 'valueSeriesIndex'` → existing `<select>` markup
- `mapScope` → keep existing map region UI (may be one composite field or two field defs)

Remove hardcoded legend/stacked blocks for bar/horizontalBar (absent from schema).

- [ ] **Step 3: Update hosts**

`ElementInspector` / `ChartDataTableModal`: pass `chartSettings={resolveChartSettings(element)}`; on patch merge:

```ts
onChange({
  chartSettings: { ...resolveChartSettings(element), ...patch.chartSettings },
})
```

When switching `chartType`, call `switchChartSettings(prev, next, resolveChartSettings(el))`.

- [ ] **Step 4: Manual sanity** — Typecheck `npx tsc -b --pretty false` (or project build) and fix call sites (`EChartPreview`, `CanvasElementView`, `canvasExport`) replacing `chartStyle` → `chartSettings` / `resolveChartSettings`.

- [ ] **Step 5: Run full `npm test` — PASS**

---

### Task 6: Sweep remaining references + export path

**Files:**
- Modify: any remaining files from `rg chartStyle`
- Modify: `src/lib/canvasExport.ts` if it reads style flags

- [ ] **Step 1: `rg "chartStyle" src` — only allow deprecated comment / migrate input typing**

- [ ] **Step 2: Ensure export uses `buildChartOption` (already) so settings flow automatically; fix any direct `chartStyle` reads

- [ ] **Step 3: Run `npm test` and `npm run build` — both PASS

---

## Spec coverage (self-review)

| Spec item | Task |
| --- | --- |
| Per-kind settings, no dual model | 1–3, 6 |
| placement inspector vs modal | 1–2, 5 |
| Basic/Horizontal defaults + force legend/stack off | 1, 4 |
| Value/X/Y tick typography + bar head radius | 1–2, 4–5 |
| All kinds migrated | 2–3 |
| Styles only in Properties | 2, 5 |
| Migrate old documents | 3 |
| Tests | 1, 2, 4, 5 |

## Placeholder / consistency check

- Names aligned: `getDefaultChartSettings`, `migrateChartSettings`, `resolveChartSettings`, `settingsFieldsFor`, `switchChartSettings`, `ChartSettings`, `ChartTextStyle`
- Vertical bar radius assertion uses `[r,r,2,2]` pattern matching current `buildBarOption`
- No TBD left in tasks

---
