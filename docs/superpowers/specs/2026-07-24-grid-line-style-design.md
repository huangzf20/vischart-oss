# Grid Line Color & Width Design

**Date:** 2026-07-24  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Bar, line, and scatter charts expose “Show grid lines”, but when enabled the stroke is hardcoded (`#edf1f7`, width `1`). Users need to set grid line color and thickness in the inspector.

## Goals

1. When `showGridLines` is checked, show color + width controls on the next row
2. Apply those values to cartesian grid `splitLine` for bar / line / scatter / candlestick
3. Keep current visual defaults so existing charts look unchanged until edited

## Non-Goals

- Separate X vs Y grid style
- Dashed/solid toggle for grid lines
- Extending this UI to heatmap / radar / gauge
- Adding grid controls to kinds that already omit `showGridLines` (`divergingBar`, `pictorialBar`, etc.)

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Approach | Extend field registry with `gridLineColor` + `gridLineWidth` |
| Defaults | Color `#edf1f7`, width `1` |
| Layout | Same inspector row: color left, width right (`row: 'gridLineStyle'`) |
| Visibility | `visibleWhen: { key: 'showGridLines', equals: true }` |
| Scope | Bar / line / scatter / candlestick kinds that already list `showGridLines` |
| Persist when hidden | Unchecking keeps stored color/width; re-check restores them |

## Settings

| Key | Type | Default | UI |
| --- | --- | --- | --- |
| `gridLineColor` | `string` | `#edf1f7` | Inspector color: “Grid color” |
| `gridLineWidth` | `number` | `1` | Inspector number: “Width” |

Changes:

- Add keys to `ChartSettings`
- Append both fields after `showGridLines` in `inspectorCartesian`
- Set defaults in `buildDefaultsForKind` for `group === 'bar' | 'line' | 'scatter'` and `candlestick`
- `ChartSettingsFields` number fallback: `gridLineWidth` → `1`; color uses string as today

## Rendering

In `chartOptions`, bar / line / scatter / candlestick paths that draw cartesian grid lines (primarily `valueAxis().splitLine`, plus any sibling `splitLine` driven by `ctx.showGrid` for those groups) use:

- `color: style.gridLineColor ?? '#edf1f7'`
- `width: px(ctx, style.gridLineWidth ?? 1)`

Do not change radar / gauge / heatmap / calendar splitLine styling.

## Testing

- Settings: for representative bar / line / scatter / candlestick kinds, defaults are `#edf1f7` / `1`; fields have correct `visibleWhen` and shared `row`
- Options: with custom color/width, built option `splitLine.lineStyle` matches; with defaults, matches previous hardcoded look

## Out of scope follow-ups

- Grid line dash pattern control
- Per-axis grid styling
