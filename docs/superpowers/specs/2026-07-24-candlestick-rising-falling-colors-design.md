# Candlestick Rising / Falling Colors Design

**Date:** 2026-07-24  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Candlestick up/down colors are hardcoded from the palette (Western green/red). Users need to set Rising and Falling colors in Properties. Per-cell / per-column colors in the data table are irrelevant for OHLC candles and should be removed for this chart kind.

## Goals

1. Expose Rising and Falling color pickers in the Properties inspector
2. Drive ECharts candlestick `itemStyle` from those settings
3. Hide data-table color affordances for candlestick

## Non-Goals

- Asian red-up / green-down toggle
- Per-candle color overrides
- Changing Open / Close / High / Low series column colors as a substitute
- Export-only color paths separate from `chartOptions`

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Approach | New `ChartSettings` keys + inspector color fields (same pattern as map / tree) |
| Labels | Rising / Falling |
| Layout | Same inspector row (`row: 'candlestickColors'`) |
| Defaults | Rising `#34a853`, Falling `#ea4335` (current Western look) |
| Data table | Disable column / row / cell color menus and hide color dots for candlestick |
| Legacy data colors | Ignore for rendering; do not force-clear stored `pointColors` / `rowColors` / series colors |

## Settings

| Key | Type | Default | UI |
| --- | --- | --- | --- |
| `candlestickRisingColor` | `string` | `#34a853` | Inspector color: “Rising” |
| `candlestickFallingColor` | `string` | `#ea4335` | Inspector color: “Falling” |

Changes:

- Add keys to `ChartSettings`
- Append both fields to the candlestick field list after appearance / cartesian, with `control: 'color'`, `placement: 'inspector'`, shared `row: 'candlestickColors'`
- Set defaults in `buildDefaultsForKind` for `candlestick`
- `ChartSettingsFields` uses existing string color path (no special number fallback)

## Rendering

In `buildCandlestickOption`:

- `itemStyle.color` / `borderColor` ← `style.candlestickRisingColor ?? '#34a853'`
- `itemStyle.color0` / `borderColor0` ← `style.candlestickFallingColor ?? '#ea4335'`

Stop using `palette[1]` / `palette[3]` for candlestick fill/border.

## Data table

When `chartType === 'candlestick'`:

- Column / Row / Cell context menus: disable (or omit) “Column color” / “Row color” / “Cell color” and “Clear color”
- Do not show color dots on headers or cells for this kind
- Tip/help copy that mentions right-click color should not claim color is available for candlestick

`fromDraft` may still persist colors if present in old drafts; options builder ignores them for candlestick.

## Testing

- Settings: candlestick defaults are `#34a853` / `#ea4335`; fields exist with shared `row` and inspector placement
- Options: custom Rising/Falling colors appear in `itemStyle`; defaults match previous hardcoded Western colors
- Data table: candlestick menus do not expose color actions (unit or component coverage as fits existing patterns)

## Out of scope follow-ups

- Rising/Falling color theme presets
- Hollow vs solid candle body toggle
- Separate wick vs body colors
