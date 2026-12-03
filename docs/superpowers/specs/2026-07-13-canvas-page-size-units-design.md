# Canvas Page Size Units & Presets Design

**Date:** 2026-07-13  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Artboard inspector only exposes raw pixel Width/Height. Users need:

1. Multiple display units (`px` / `mm` / `cm` / `in`) with the same unit reflected on element Size & Position width/height
2. Cascading size presets for common social / presentation / print formats

## Goals

1. Unit selector next to artboard Width/Height; display values convert while storage stays in pixels
2. Shared `displayUnit` so FrameInspector width/height labels and inputs follow the same unit
3. Cascading preset picker: group → template, applying the listed sizes
4. Configurable DPI (`96` / `150` / `300`, default `96`) for physical-unit conversion; Print presets auto-switch to their labeled unit (cm or mm)

## Non-Goals

- Changing element `x` / `y` / `rotation` to physical units
- Storing artboard or frames as physical sizes in the model
- E-commerce presets (not in the approved list)
- Introducing a third-party Cascader / UI library
- Per-slide unit/DPI (document-level preference only for v1)

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Approach | Display unit + conversion layer; model stays pixels |
| Units | `px` \| `mm` \| `cm` \| `in` |
| DPI | `96` \| `150` \| `300`, default `96`; shown only when unit is physical |
| Print preset unit | Auto-switch to template’s labeled unit (cm or mm) |
| Pixel preset unit | Selecting social/presentation presets sets `displayUnit` to `px` |
| FrameInspector sync | width/height only; show unit in label; no separate unit control |
| Cascader UI | Lightweight custom popover (match existing pickers) |
| Preset mismatch | Manual size edit that no longer matches a preset → show「Custom」|

## Model

Internal sizes remain:

```ts
export type ArtboardSize = {
  width: number;  // px
  height: number; // px
};
```

Add document-level display preference (persist with canvas document):

```ts
export type DisplayUnit = 'px' | 'mm' | 'cm' | 'in';
export type DisplayDpi = 96 | 150 | 300;

export type CanvasDisplaySettings = {
  displayUnit: DisplayUnit;
  dpi: DisplayDpi;
};

// On CanvasDocument (or equivalent persisted field):
// displaySettings?: CanvasDisplaySettings;
```

Defaults when missing: `{ displayUnit: 'px', dpi: 96 }`.

Normalize on load; do not rewrite historical pixel values when unit/DPI changes.

## Conversion

```ts
// unitBase: inches per unit
// px = 1, in = 1, cm = 2.54, mm = 25.4
px = physical * (dpi / unitBase)
physical = px * (unitBase / dpi)
```

Rounding for UI: show a sensible precision (e.g. integers for px; 1–2 decimals for mm/cm/in). Write-back rounds to integer pixels.

Constraints (`min` width/height) continue to be evaluated in pixels after conversion.

## Preset Catalog

Cascader groups and templates (exact list):

### Instagram
| Template | Size |
| --- | --- |
| Instagram Reel | 1080 × 1920 px |
| Instagram 帖子（4:5） | 1080 × 1350 px |
| Instagram 快拍 | 1080 × 1920 px |
| Instagram 广告（4:5） | 1080 × 1350 px |
| 动态 Instagram 帖子 | 1080 × 1350 px |
| Instagram 快拍广告 | 1080 × 1920 px |
| Instagram 帖子（3:4） | 1080 × 1440 px |

### TikTok
| Template | Size |
| --- | --- |
| TikTok 视频 | 1080 × 1920 px |

### Facebook
| Template | Size |
| --- | --- |
| Facebook 视频 | 1080 × 1080 px |
| Facebook 帖子 | 940 × 788 px |
| Facebook 封面（横版） | 851 × 315 px |
| Facebook 快拍 | 1080 × 1920 px |
| Facebook 广告 | 1200 × 628 px |
| Facebook 活动封面 | 1920 × 1080 px |
| Facebook 商店 LOGO | 2000 × 2000 px |
| 动画 Facebook 封面 | 851 × 315 px |
| Facebook 商店广告 | 1200 × 628 px |

### YouTube
| Template | Size |
| --- | --- |
| YouTube 缩略图 | 1280 × 720 px |
| YouTube 片头 | 1920 × 1080 px |
| YouTube 横幅 | 2560 × 1440 px |

### 演示文稿
| Template | Size |
| --- | --- |
| 演示文稿（16:9） | 1920 × 1080 px |
| 演示文稿（4:3） | 1024 × 768 px |

### Print（印刷物料）
| Template | Size | Unit |
| --- | --- | --- |
| 海报（竖版 A2） | 42 × 59.4 | cm |
| 传单（竖版 A4） | 210 × 297 | mm |
| 明信片（横版） | 148 × 105 | mm |
| 横幅（横版） | 1000 × 500 | mm |
| 装订文件（A4） | 21 × 29.7 | cm |
| 商业广告宣传卡（竖版） | 9.9 × 21 | cm |

Print apply flow:

1. Set `displayUnit` to the template unit
2. Convert physical size → px using current `dpi`
3. Patch artboard width/height

Pixel preset apply flow:

1. Set artboard to listed px size
2. Set `displayUnit` to `px`

## UI

### ArtboardInspector — Canvas section

1. **Preset cascader** — trigger shows matched template name or「Custom」; hover/click group opens submenu of templates
2. **Width / Height** — number inputs showing converted values; shared unit `<select>` to the right of the pair
3. **DPI** — visible only when `displayUnit` is `mm` / `cm` / `in`; options 96 / 150 / 300; changing DPI refreshes displayed physical values without rewriting pixels

Background section unchanged.

### FrameInspector — Size & Position

- `width` / `height` inputs use shared `displayUnit` + `dpi` for display and edit
- Labels include unit, e.g. `width (mm)`
- No unit selector here
- `x` / `y` / `rotation` / `layer` unchanged (still px / degrees / layer index)

## State ownership

- `displaySettings` owned by canvas document / page state, passed into both `ArtboardInspector` and `FrameInspector`
- Changing unit/DPI updates preferences only; artboard/element pixels unchanged until the user edits a dimensional field or applies a preset

## Testing

- Unit conversion round-trip helpers (px ↔ mm/cm/in at each DPI)
- Print preset → expected px at 96 / 150 / 300
- Pixel preset sets unit to `px`
- Custom detection when size no longer matches any preset
- FrameInspector width/height write-back produces correct integer pixels

## Out of scope follow-ups

- E-commerce preset group
- Per-slide display settings
- Showing physical size in export dialog
