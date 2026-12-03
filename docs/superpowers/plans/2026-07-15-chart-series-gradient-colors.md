# Chart Series Gradient Colors Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let chart series / row / cell colors use CSS gradients (via the shared color picker), and convert those strings into ECharts linear/radial paints when building options.

**Architecture:** Keep storing colors as `string` (`#hex` or CSS `linear-gradient` / `radial-gradient`). Add `cssColorToEchartsPaint` in `gradientPaint.ts`. Route every user color override in `chartOptions.ts` through it. Replace the data-table context-menu swatch UI with `ColorPickerPopover`.

**Tech Stack:** React 19, TypeScript, ECharts 6 (object-form gradients), Vitest, existing `ColorPickerPopover` / `parseGradientCss`.

**Spec:** `docs/superpowers/specs/2026-07-15-chart-series-gradient-colors-design.md`

---

## File map

| File | Responsibility |
| --- | --- |
| `src/lib/gradientPaint.ts` | Add `cssColorToEchartsPaint` (+ optional helper) |
| `src/lib/gradientPaint.test.ts` | Unit tests for paint conversion |
| `src/lib/chartOptions.ts` | Convert all user color overrides before ECharts |
| `src/lib/chartOptions.test.ts` | Smoke: bar/line/area/pie with series gradient |
| `src/lib/chartTableDraft.test.ts` | Round-trip gradient CSS strings |
| `src/lib/canvasModel.ts` | Comment-only: colors may be CSS gradients |
| `src/components/canvas/ChartDataTableModal.tsx` | Replace swatch submenu with `ColorPickerPopover`; fix `hexToTint` |

---

### Task 1: `cssColorToEchartsPaint` + tests

**Files:**
- Create: `src/lib/gradientPaint.test.ts`
- Modify: `src/lib/gradientPaint.ts`

- [ ] **Step 1: Write the failing test**

```ts
/**
 * Tests for CSS → ECharts paint conversion.
 * Author: Mike
 */
import { describe, expect, it } from 'vitest';
import { cssColorToEchartsPaint } from './gradientPaint';

describe('cssColorToEchartsPaint', () => {
  it('passes solid colors through', () => {
    expect(cssColorToEchartsPaint('#4285f4')).toBe('#4285f4');
    expect(cssColorToEchartsPaint('rgba(0,0,0,0.5)')).toBe('rgba(0,0,0,0.5)');
  });

  it('converts linear gradients to ECharts object form', () => {
    const paint = cssColorToEchartsPaint(
      'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)',
    );
    expect(paint).toMatchObject({
      type: 'linear',
      colorStops: [
        { offset: 0, color: '#ff0000' },
        { offset: 1, color: '#0000ff' },
      ],
    });
    if (typeof paint === 'string' || paint.type !== 'linear') {
      throw new Error('expected linear paint');
    }
    expect(paint.x).toBeCloseTo(0, 5);
    expect(paint.y).toBeCloseTo(0.5, 5);
    expect(paint.x2).toBeCloseTo(1, 5);
    expect(paint.y2).toBeCloseTo(0.5, 5);
  });

  it('converts radial gradients to ECharts object form', () => {
    expect(
      cssColorToEchartsPaint('radial-gradient(circle, #ffffff 0%, #000000 100%)'),
    ).toEqual({
      type: 'radial',
      x: 0.5,
      y: 0.5,
      r: 0.5,
      colorStops: [
        { offset: 0, color: '#ffffff' },
        { offset: 1, color: '#000000' },
      ],
    });
  });

  it('falls back to first stop for unparseable gradient-looking values', () => {
    expect(cssColorToEchartsPaint('linear-gradient(bad)')).toBe('#000000');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/gradientPaint.test.ts`

Expected: FAIL — `cssColorToEchartsPaint` is not exported.

- [ ] **Step 3: Implement conversion**

Append to `src/lib/gradientPaint.ts` (add `GradientValue` to the existing `colorPalettes` import):

```ts
export type EChartsColorStop = { offset: number; color: string };

export type EChartsLinearPaint = {
  type: 'linear';
  x: number;
  y: number;
  x2: number;
  y2: number;
  colorStops: EChartsColorStop[];
};

export type EChartsRadialPaint = {
  type: 'radial';
  x: number;
  y: number;
  r: number;
  colorStops: EChartsColorStop[];
};

export type EChartsColorPaint = string | EChartsLinearPaint | EChartsRadialPaint;

function toEchartsColorStops(gradient: GradientValue): EChartsColorStop[] {
  return [...gradient.stops]
    .sort((a, b) => a.offset - b.offset)
    .map((stop) => ({ offset: stop.offset / 100, color: stop.color }));
}

/** Unit-box coords (0–1) matching `linearGradientObjectBoxCoords` math. */
export function linearGradientUnitCoords(angleDeg: number) {
  const angleRad = (angleDeg * Math.PI) / 180;
  const sin = Math.sin(angleRad);
  const cos = Math.cos(angleRad);
  return {
    x: 0.5 - sin * 0.5,
    y: 0.5 + cos * 0.5,
    x2: 0.5 + sin * 0.5,
    y2: 0.5 - cos * 0.5,
  };
}

/**
 * Convert a solid CSS color or CSS gradient string into an ECharts color value.
 * Prefer object-form gradients (no `echarts.graphic` import required).
 */
export function cssColorToEchartsPaint(value: string): EChartsColorPaint {
  if (!isGradientValue(value)) {
    return value;
  }

  const parsed = parseGradientCss(value);
  if (!parsed || parsed.stops.length === 0) {
    return getFallbackSolidColor(value);
  }

  const colorStops = toEchartsColorStops(parsed);
  if (parsed.type === 'radial') {
    return { type: 'radial', x: 0.5, y: 0.5, r: 0.5, colorStops };
  }

  const coords = linearGradientUnitCoords(parsed.angle);
  return { type: 'linear', ...coords, colorStops };
}

/** Convenience for optional series/point overrides. */
export function optionalEchartsPaint(
  value: string | null | undefined,
): EChartsColorPaint | undefined {
  return value ? cssColorToEchartsPaint(value) : undefined;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/lib/gradientPaint.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/gradientPaint.ts src/lib/gradientPaint.test.ts
git commit -m "$(cat <<'EOF'
Add CSS-to-ECharts gradient paint conversion.

EOF
)"
```

---

### Task 2: Wire conversion into `chartOptions`

**Files:**
- Modify: `src/lib/chartOptions.ts`
- Modify: `src/lib/chartOptions.test.ts`
- Modify: `src/lib/canvasModel.ts` (comments only)

- [ ] **Step 1: Write failing smoke tests for gradient series colors**

Append to `src/lib/chartOptions.test.ts`:

```ts
describe('series gradient colors', () => {
  const gradient = 'linear-gradient(180deg, #ff0000 0%, #0000ff 100%)';

  function withSeriesGradient(kind: ChartElement['chartType']): ChartElement {
    const def = getChartTypeDef(kind);
    if (!def) {
      throw new Error(`missing def ${kind}`);
    }
    const element = chartElementFor(def);
    element.data = {
      ...element.data,
      series: element.data.series.map((entry, index) =>
        index === 0 ? { ...entry, color: gradient } : entry,
      ),
    };
    return element;
  }

  it.each(['bar', 'line', 'area', 'pie'] as const)(
    'builds %s options with a series gradient without throwing',
    (kind) => {
      const option = buildChartOption(withSeriesGradient(kind));
      expect(option.series).toBeTruthy();
      const series = option.series as Array<{
        itemStyle?: { color?: unknown };
        lineStyle?: { color?: unknown };
        areaStyle?: { color?: unknown };
        data?: unknown;
      }>;
      const first = series[0];
      expect(first).toBeTruthy();
      const paint =
        first.itemStyle?.color ??
        first.lineStyle?.color ??
        first.areaStyle?.color;
      if (paint && typeof paint === 'object') {
        expect(paint).toMatchObject({ type: 'linear' });
      } else {
        // pie may put colors on data items; series still builds
        expect(option).toBeTruthy();
      }
    },
  );

  it('converts point-level gradient overrides in toSeriesData path', () => {
    const element = withSeriesGradient('bar');
    element.data.series[0] = {
      ...element.data.series[0]!,
      color: undefined,
      pointColors: [gradient, null],
    };
    const option = buildChartOption(element);
    const series = option.series as Array<{
      data: Array<number | { itemStyle?: { color?: { type?: string } } }>;
    }>;
    const firstPoint = series[0]?.data[0];
    expect(typeof firstPoint).toBe('object');
    if (typeof firstPoint === 'object' && firstPoint) {
      expect(firstPoint.itemStyle?.color).toMatchObject({ type: 'linear' });
    }
  });
});
```

- [ ] **Step 2: Run tests — expect wrong paint shape**

Run: `npm test -- src/lib/chartOptions.test.ts`

Expected: FAIL on `toMatchObject({ type: 'linear' })` because raw CSS strings are still passed through.

- [ ] **Step 3: Wire conversion at shared choke points**

In `src/lib/chartOptions.ts`:

1. Add import:

```ts
import { cssColorToEchartsPaint } from './gradientPaint';
```

2. Replace `toSeriesData`:

```ts
function toSeriesData(points: ResolvedPoint[]) {
  return points.map((point) =>
    point.color
      ? { value: point.value, itemStyle: { color: cssColorToEchartsPaint(point.color) } }
      : point.value,
  );
}
```

3. Convert every **user override** color site (not palette defaults):

| Location | Change |
| --- | --- |
| Bar `itemStyle` `entry.color` | `cssColorToEchartsPaint(entry.color)` |
| Diverging `positiveColor` from `primary.color` | convert |
| Diverging per-point `point.color` | convert |
| Line `lineStyle.color` / `itemStyle.color` | convert |
| Area when `entry.color` | also set `areaStyle.color` to converted paint |
| Pie data `point?.color` | convert |
| Scatter `primary.color` | convert |
| Radar `entry.color` itemStyle/lineStyle | convert |
| Pictorial `point.color` when present | convert |

Pattern:

```ts
...(entry.color ? { color: cssColorToEchartsPaint(entry.color) } : {}),
```

For line/area builder, change the area branch to:

```ts
...(isArea
  ? {
      areaStyle: {
        opacity: isStacked ? 0.6 : 0.28,
        ...(entry.color ? { color: cssColorToEchartsPaint(entry.color) } : {}),
      },
    }
  : {}),
```

Do **not** convert `ctx.palette[...]` defaults unless the value came from a user override field.

4. Update comments on `ChartSeries.color` / `pointColors` / `ChartData.rowColors` in `src/lib/canvasModel.ts` to mention CSS gradients.

- [ ] **Step 4: Run tests**

Run: `npm test -- src/lib/chartOptions.test.ts src/lib/gradientPaint.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/chartOptions.ts src/lib/chartOptions.test.ts src/lib/canvasModel.ts
git commit -m "$(cat <<'EOF'
Apply ECharts gradient paints for chart series colors.

EOF
)"
```

---

### Task 3: Draft round-trip for gradient strings

**Files:**
- Modify: `src/lib/chartTableDraft.test.ts`

- [ ] **Step 1: Add round-trip test**

```ts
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
      },
    ],
    rowColors: [gradient, null],
  };
  expect(fromDraft(toDraft(colored))).toEqual(colored);
});
```

- [ ] **Step 2: Run test**

Run: `npm test -- src/lib/chartTableDraft.test.ts`

Expected: PASS (strings are opaque). If anything strips non-hex, fix `fromDraft`/`toDraft`.

- [ ] **Step 3: Commit**

```bash
git add src/lib/chartTableDraft.test.ts
git commit -m "$(cat <<'EOF'
Cover gradient CSS round-trip in chart table draft tests.

EOF
)"
```

---

### Task 4: Data-table color UI → `ColorPickerPopover`

**Files:**
- Modify: `src/components/canvas/ChartDataTableModal.tsx`
- Modify: `src/components/canvas/ChartDataTableModal.module.css` (only if submenu spacing needs a tweak)

- [ ] **Step 1: Update imports and `hexToTint`**

```ts
import { getFallbackSolidColor } from '../../lib/gradientPaint';
import { isGradientValue } from '../../lib/colorPalettes';
import { ColorPickerPopover } from './ColorPickerPopover';

function hexToTint(color: string): string {
  const solid = isGradientValue(color) ? getFallbackSolidColor(color) : color;
  if (/^#[0-9a-fA-F]{6}$/.test(solid)) {
    return `${solid}2b`;
  }
  return solid;
}
```

- [ ] **Step 2: Replace swatch submenu with ColorPickerPopover**

Delete `COLOR_SWATCHES`.

Replace `renderColorSubmenu` with:

```tsx
const normalizePickerColor = (value: string): string | null =>
  value === 'transparent' ? null : value;

const renderColorSubmenu = (target: MenuTarget) => {
  const current =
    target.kind === 'column'
      ? (draft.columns[target.columnIndex]?.color ?? null)
      : target.kind === 'row'
        ? (draft.rows[target.rowIndex]?.color ?? null)
        : (draft.rows[target.rowIndex]?.cellColors[target.columnIndex] ?? null);

  return (
    <div className={styles.submenuPanel}>
      <ColorPickerPopover
        allowClear
        allowGradient
        label="Color"
        onChange={(value) => {
          const next = normalizePickerColor(value);
          setColorInDraft(target, next);
          if (next === null) {
            setMenu(null);
            setOpenSubmenu(null);
          }
        }}
        placeholder={!current}
        value={current ?? '#4285f4'}
      />
      <button
        className={styles.menuItem}
        onClick={() => applyColor(target, null)}
        type="button"
      >
        Clear color
      </button>
    </div>
  );
};
```

Notes:

- `allowClear` emits `'transparent'` — map to `null` so draft clears correctly.
- Keep explicit **Clear color** for discoverability.
- Color dots already use `style={{ background: color }}` — gradients preview without further changes.

- [ ] **Step 3: Manual smoke**

Run: `npm run dev`

1. Chart → Edit data → column color → Gradient → commit → bars show gradient
2. Row gradient applies across the row
3. Cell gradient overrides one point
4. Clear removes override
5. Solid hex still works

- [ ] **Step 4: Run full unit suite**

Run: `npm test`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/canvas/ChartDataTableModal.tsx src/components/canvas/ChartDataTableModal.module.css
git commit -m "$(cat <<'EOF'
Use ColorPickerPopover for chart data color overrides.

EOF
)"
```

---

## Spec coverage checklist

| Spec requirement | Task |
| --- | --- |
| Series + row + cell store CSS gradients as strings | 3, 4 |
| `cssColorToEchartsPaint` solid/linear/radial/fallback | 1 |
| Wire `toSeriesData` + series item/line/area paints | 2 |
| All chart kinds using user overrides | 2 |
| Fallback first stop | 1 |
| Export via `buildChartOption` | 2 (no separate export task) |
| Replace submenu with `ColorPickerPopover` | 4 |
| `hexToTint` / dots handle gradients | 4 |
| Unit + draft tests | 1, 2, 3 |

## Out of scope (do not implement)

- Palette / visualMap gradient editing
- Structured `Paint` model types
- Series color controls in `ChartSettingsFields`
