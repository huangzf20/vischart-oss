# Sunburst Chart Group Design

**Date:** 2026-07-16  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Sunburst currently lives under the `tree` group as a single kind (`sunburst`). Reference visuals show four distinct sunburst presentations that deserve their own insert-panel tiles and sample data, separate from node-link trees and treemap.

## Goals

1. Add a dedicated `sunburst` chart group in the insert panel
2. Move existing `sunburst` into that group (keep kind id `sunburst` as Classic)
3. Add three more kinds covering Rounded Ring, Multi-level (flavor), and Radial Labels (books)
4. Give each kind its own default hierarchical sample data and ECharts option preset
5. Keep `treemap` and node-link trees in `tree`

## Non-Goals

- Star-rating rich icons on book-style outer labels
- Moving `treemap` into the sunburst group
- A settings control to switch sunburst “variants” after insert
- Schema migration for existing canvas documents (kind id `sunburst` unchanged)

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Approach | Four independent `ChartKind`s (same pattern as pie / donut) |
| Existing kind | Keep `sunburst`; change `group` from `tree` → `sunburst` |
| New kinds | `sunburstRounded`, `sunburstFlavor`, `sunburstBooks` |
| Differentiation | Visual preset **and** independent `defaultData` per kind |
| Book labels | Radial outer labels + warm/dark palette; no star icons |
| Settings | Reuse existing sunburst-capable settings (title, value labels, etc.); no variant picker |
| Data model | Existing hierarchy via `buildHierarchy`; no new ChartData shape |

## Types & grouping

```ts
export type ChartGroupId =
  | 'bar' | 'line' | 'pie' | 'scatter' | 'heatmap'
  | 'graph' | 'tree' | 'sunburst' | 'map' | 'other';

// chartGroups entry
{ id: 'sunburst', label: 'Sunburst' }
```

| kind | Label | Visual intent | Default data theme |
| --- | --- | --- | --- |
| `sunburst` | Classic | Solid center-out rings, radial in-segment labels | Family / org hierarchy |
| `sunburstRounded` | Rounded Ring | Inner hole, large borderRadius, wide gaps; labels off/weak | Same structure, simplified |
| `sunburstFlavor` | Multi-level | Colorful multi-ring; inner inside / outer outside labels via `levels` | Drink flavor lexicon (trimmed) |
| `sunburstBooks` | Radial Labels | Warm palette, space for outer radial labels | Book categories (trimmed) |

## Option presets

Shared: `type: 'sunburst'`, hierarchy from `buildHierarchy`, `baseOption`, tooltip.

| kind | radius | itemStyle | label | palette / colors |
| --- | --- | --- | --- | --- |
| `sunburst` | `[0, ~85%]` | Small radius, thin white border | Radial, respect `showValueLabels` | Default palette |
| `sunburstRounded` | `[~20%, ~90%]` | Large radius, thick white border | Default off | Default palette; optional branch highlight in sample |
| `sunburstFlavor` | `[0, ~95%]` | Thin borders | Per-level inside / outside | Node or branch colors for multi-hue look |
| `sunburstBooks` | `[0, ~70%]` (room for outer text) | Thin borders | Outer radial labels; light text on dark-friendly style | Warm red/orange default palette |

Sample trees stay modest in depth/breadth so insert preview and canvas remain readable.

## Touchpoints

- `src/lib/chartTypes.ts` — group + defs + sample data
- `src/lib/canvasModel.ts` — `ChartKind` union
- `src/lib/chartOptions.ts` — option branches / helper
- `src/lib/chartSettings.ts` (+ tests) — treat new kinds like sunburst
- `scripts/generate-chart-previews.mjs` + `public/chart-previews/` — four previews
- Tests: `chartTypes`, `chartOptions`, `chartSettings` (and any kind lists)

## Acceptance

1. Insert panel shows **Sunburst** with four tiles
2. **Tree** no longer lists sunburst
3. Inserted charts visually approximate Classic / Rounded Ring / Multi-level / Radial Labels
4. Existing canvas elements with `chartType: 'sunburst'` still render
5. Related unit tests pass; previews generate for all four kinds

## Out of scope follow-ups

- Rich-text star ratings on book labels
- Deep ECharts `levels` authoring UI in the properties panel
