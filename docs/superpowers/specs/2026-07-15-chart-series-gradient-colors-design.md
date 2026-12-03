# Chart Series Gradient Colors Design

**Date:** 2026-07-15  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Chart series / row / cell colors are solid hex only. The data-table context menu uses a simple swatch grid plus `<input type="color">`. Shapes, text, and artboard backgrounds already support CSS gradients via `ColorPickerPopover`, but chart data colors do not — even though ECharts can paint with `LinearGradient` / `RadialGradient`.

## Goals

1. Column (series), row, and cell colors all accept solid **or** CSS gradient values
2. Replace the data-table color submenu with `ColorPickerPopover` (`allowGradient`, clearable)
3. Convert CSS gradient strings to ECharts paint objects when building chart options
4. Cover all chart kinds that already accept a color override; unsupported paint paths fall back to the gradient’s first stop
5. Keep live canvas and export in sync (export already uses `buildChartOption`)

## Non-Goals

- Changing palette presets / automatic series colors into gradients
- Map `visualMap` continuous scales as user-authored gradients
- Structured `Paint` union types in the document model (keep `string`)
- Per-bar custom gradient direction UI beyond the shared picker angle/stops
- Guaranteeing perfect stroke gradients on thin line charts (fallback to first stop is OK)

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Scope | Series + row + cell colors |
| Storage | Keep `string` (`#hex` or `linear-gradient(...)` / `radial-gradient(...)`) |
| Approach | CSS string through model; convert at ECharts option build time |
| UI | Replace submenu swatches with `ColorPickerPopover` |
| Chart coverage | All kinds that set `itemStyle` / `lineStyle` / `areaStyle` color from data overrides |
| Fallback | Parse failure or unsupported paint use → first gradient stop (via `getFallbackSolidColor`) |
| Export | No separate path; `buildChartOption` conversion covers PNG / JPEG / PPTX / thumbnails |

## Model

No schema migration. Existing fields already store strings:

```ts
export type ChartSeries = {
  name: string;
  data: number[];
  /** Series-level color; solid hex or CSS gradient */
  color?: string;
  /** Per-point overrides; solid hex or CSS gradient */
  pointColors?: (string | null)[];
};

export type ChartData = {
  xAxis: string[];
  series: ChartSeries[];
  /** Per-row overrides; solid hex or CSS gradient */
  rowColors?: (string | null)[];
};
```

Draft helpers (`setColumnColor` / `setRowColor` / `setCellColor`) already accept `string | null` — no API change beyond allowing gradient strings through validation that currently assumes hex (if any).

## Paint conversion

Add `cssColorToEchartsPaint(value: string)` (prefer `src/lib/gradientPaint.ts` next to existing CSS→canvas helpers):

1. If not a gradient → return `value` unchanged
2. `parseGradientCss(value)`; on failure → `getFallbackSolidColor(value)`
3. Map stops to ECharts color stops (`offset / 100`)
4. Linear: reuse `linearGradientObjectBoxCoords(angle)` → `echarts.graphic.LinearGradient(x1, y1, x2, y2, stops)` with object-bounding-box units (0–1)
5. Radial: `echarts.graphic.RadialGradient(0.5, 0.5, 0.5, stops)` (circle in object box)

Wire conversion at the shared choke points in `chartOptions.ts`:

- `toSeriesData` point `itemStyle.color`
- Series-level `itemStyle.color` / `lineStyle.color`
- Area charts: when a series color is set, also apply the converted paint to `areaStyle.color` (opacity may stay as today)

Do **not** convert palette index colors or map visualMap ranges unless they already come from user overrides.

Helpers that assume hex (e.g. `hexToTint` in the data table) must use `getFallbackSolidColor` before tinting, or skip tint for gradients.

## UI

In `ChartDataTableModal`:

- Remove `COLOR_SWATCHES` submenu + native color input for column / row / cell color
- Open `ColorPickerPopover` from the context-menu color action (or embed it as the submenu body)
- Props: `allowGradient`, `allowClear`, `value` = current color or a neutral placeholder when unset
- On change: existing `setColumnColor` / `setRowColor` / `setCellColor`
- Color dots in header / row / cell keep `style={{ background: color }}` so gradients preview correctly

## Export

No dedicated export work. Charts rasterize via `buildChartOption` → ECharts `getDataURL`. Once option colors are ECharts gradients, export matches the canvas.

## Testing

1. Unit tests for `cssColorToEchartsPaint`: solid, linear, radial, invalid
2. Draft round-trip: column / row / cell colors retain gradient CSS strings
3. Smoke: bar / line / area / pie with series gradient render without option errors

## Out of scope follow-ups

- Dedicated series-color controls in `ChartSettingsFields` (data modal remains the editor)
- Gradient-aware automatic palettes
