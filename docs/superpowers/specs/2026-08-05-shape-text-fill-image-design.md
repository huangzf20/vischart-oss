# Shape Text + Fill Image Design

**Date:** 2026-08-05  
**Author:** Mike  
**Status:** Draft for review  

## Goal

Let a **whitelist** of canvas shapes behave more like PowerPoint shapes:

1. **In-shape text** — type inside the shape (double-click or inspector), with basic typography and vertical alignment.
2. **Fill Image** — clip an image into the shape path, stacked under text. Picker UX matches slide background (`BackgroundAssetPicker`).

Text and fill image may coexist: image below, text above.

## Non-goals (v1)

- Rich content on every `ShapeKind` (lines, arrows, etc.)
- Picture fill adjustments / vignette (pan / zoom / fit are supported; the colour-correction suite is not)
- Text layout that follows irregular path outlines (v1 uses fixed per-kind rectangular insets, not path-aware fitting)
- Parent/child element grouping for shape + text
- Shape text feature parity with standalone `TextElement` (no curve, strikethrough, underline, role in v1)
- Separate “text box” tool inside Elements panel (already covered by Text tool)

## Decisions

| Topic | Choice |
|-------|--------|
| Architecture | Extend `ShapeElement` with optional `text` + `fillImage` |
| Whitelist | Closed shapes with a usable interior: `rect`, `circle`, `triangle`, `triangleDown`, `rightTriangle`, `diamond`, `pentagon`, `hexagon`, `parallelogram`, `trapezoid`, `chevron`, `arch`, `quarterCircle`, `bookmark`, `blockArrow`, `arrowDouble`, `cross`, `star`, `heart`, `scallop`, `burst8`, `burst12`, `speechRect`, `speechOval`, `cloud` |
| Text + image | Can coexist (image under text) |
| Text entry | Double-click on canvas **and** inspector Add text / style fields |
| Fill Image source | Same as background: `BackgroundAssetPicker` |
| Fill Image model | `{ src, fit?, scale?, offsetX?, offsetY? }` — same transform fields as `BackgroundImage`, so both share `computeBackgroundDrawRect` |
| Text style (v1) | content, fontFamily, fontSize, fontWeight, color, align, lineHeight, verticalAlign |
| Empty text | Clearing content removes the `text` field |
| Non-whitelist | No double-click edit and no inspector sections; existing data still renders |
| Text layout | Reuse `TextElement` layout via a synthetic-element adapter rather than a parallel implementation |

## Data model

### Capability helper

```ts
export function shapeSupportsRichContent(kind: ShapeKind): boolean
```

Returns true only for the whitelist above.

### ShapeElement additions

```ts
export type ShapeText = {
  content: string;
  color: string;
  fontSize: number;
  fontWeight: number;
  fontFamily?: string;
  lineHeight?: number | string;
  align: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
};

export type ShapeFillImage = {
  src: string;
  fit?: 'contain' | 'cover';
  /** Zoom relative to fit size. Default 1; range 0.1…5. */
  scale?: number;
  /** Pan: -1 fully outside one side … 1 fully outside the other. Default 0. */
  offsetX?: number;
  offsetY?: number;
};

export type ShapeElement = CanvasElementBase & {
  // …existing fields…
  text?: ShapeText;
  fillImage?: ShapeFillImage;
};
```

### Defaults when adding text

| Field | Default |
|-------|---------|
| `content` | `Text` |
| `color` | `#182231` |
| `fontSize` | `24` |
| `fontWeight` | `600` |
| `fontFamily` | omit (canvas default) |
| `lineHeight` | omit (normal) |
| `align` | `center` |
| `verticalAlign` | `middle` |

### Patch / persistence

- Extend `CanvasElementPatch` with `text` / `fillImage`.
- `updateCanvasElement` merges shallowly (`{ ...element, ...patch }`), so a patch that touches one nested key replaces the whole object. Callers **must** spread the previous value: `onChange({ text: { ...element.text, fontSize } })`. Clearing uses `{ text: undefined }` / `{ fillImage: undefined }`.
- Document load/save passes fields through unchanged; no migration required for old documents (fields absent).

## Interaction

### Canvas (whitelist only)

1. Single click / drag / resize — unchanged.
2. Double-click — enter in-place text edit (reuse Text `textarea` edit pattern).
   - If `text` missing, create defaults then edit.
   - Escape cancels; blur commits.
   - Commit with empty/whitespace-only content → remove `text`.
3. While editing: block move/resize (same as `TextElement`).

### Inspector (`ElementInspector` / `ShapeStyleFields`)

Only when `shapeSupportsRichContent(shapeKind)`:

1. Existing Fill / Border / Opacity / Arrow head (unchanged).
2. **Fill Image**
   - Choose → open `BackgroundAssetPicker`.
   - On select → set `fillImage: { src, fit: 'cover' }`, which resets any previous pan / zoom.
   - When set → thumbnail preview + Replace / Remove, plus Fit, Zoom, Horizontal, Vertical and Reset position — the same controls and ranges as the slide background.
3. **Text**
   - No `text` → “Add text” button (same defaults as double-click).
   - Has `text` → fields for content + typography listed above + “Remove text”.

Non-whitelist shapes: no Fill Image / Text sections; double-click does nothing for text.

## Rendering

### Synthetic TextElement adapter

Shape text does **not** get its own layout implementation. A helper builds a throwaway `TextElement` positioned in the shape's content box:

```ts
export function shapeTextAsTextElement(shape: ShapeElement): TextElement | null
```

- Frame = shape content box (see inset rules below), with the vertical offset applied for `verticalAlign` using `resolveTextLineHeightPx` + `measureTextHeight`.
- Export then calls the existing `drawTextElement(context, synthetic)`, inheriting `wrapTextLines`, alignment, line height, letter spacing and `resolveCanvasFillStyle` gradient support.
- Live canvas builds its text style from the same synthetic element, so DOM and canvas2d cannot drift — the concern behind the `canvas-export-sync` workspace rule.
- Font preloading passes the synthetic elements alongside real text elements (see below).

### Content box insets

| Kind | Content box |
|------|-------------|
| `rect`, `speechRect` | Full bounds minus ~10px padding (`speechRect` stops above the tail) |
| `circle` | Square inscribed in the drawn circle, whose diameter is `min(width, height)`, not the frame |
| `speechOval`, `cloud`, `diamond`, `hexagon`, `scallop` | Inset to the centered region that stays inside the outline |
| `triangle`, `triangleDown`, `rightTriangle`, `trapezoid`, `pentagon`, `arch`, `heart`, `quarterCircle` | Biased toward the wide part of the outline (e.g. bottom for `triangle`, top for `triangleDown`, lower-left for `quarterCircle`) |
| `parallelogram`, `chevron`, `blockArrow`, `bookmark` | Limited to the span that is solid across the whole box height (shaft for `blockArrow`, above the notch for `bookmark`) |
| `cross`, `arrowDouble` | The solid arm: the middle horizontal third for `cross`, the shaft between the two heads for `arrowDouble` |
| `burst8`, `burst12`, `star` | Rectangle inside the inner radius of the spikes |

Rationale: an AABB-padded box overflows the slanted edges of triangles and the lobes of cloud/speech shapes. Fixed per-kind ratios are cheap and avoid path-aware layout in v1.

### Live canvas (`renderShape` / `CanvasElementView`)

Paint order inside the shape frame:

1. Solid / gradient `fill`
2. `fillImage` clipped to shape geometry (`clipPath` + image). The image box comes from `computeBackgroundDrawRect(frame, naturalSize, fillImage)`, with `useImageNaturalSize` supplying the source size; until it loads, the layer falls back to a plain cover fit (`xMidYMid slice`)
3. Stroke
4. Text overlay (absolute layer over the content box)

Edit mode: `textarea` over the content box; unlike `TextElement`, editing never auto-resizes the shape frame.

### Export (`canvasExport.ts`)

Extend `drawShapeElement` with the same paint order (fill → clipped image → stroke → synthetic `drawTextElement`). `drawShapeFillImage` calls the same `computeBackgroundDrawRect` the canvas uses, so pan / zoom cannot drift between the two. It takes the frame origin explicitly because path shapes translate the context to the frame before clipping while rect / circle do not.

**Async signature change (required).** `drawShapeElement` and `resolveShapeData` are currently synchronous, but drawing `fillImage` needs `await loadImageElement(...)`. Both become `async`, and their call sites must await:

- `renderSlideCanvas` shape branch
- `exportToPptx` shape branch (`slide.addImage({ data: await resolveShapeData(element) })`)

PPTX still rasterizes shapes wholesale, so the 2d path covers it.

### Asset resolution (required)

`asset:` refs from `BackgroundAssetPicker` only resolve for image elements today. Shape `fillImage.src` must join every place that walks srcs:

| Location | Change |
|----------|--------|
| `collectAssetRefs` (`src/lib/userAssets.ts`) | Also push `element.fillImage?.src` for shapes |
| `mapElement` (`src/lib/userAssets.ts`) | Rewrite `fillImage.src` for shapes |
| `CanvasElementView` `displaySrc` prop | Generalize so a shape can receive a resolved fill-image URL (single-string prop is image-only today) |
| `CanvasPage`, `SharedCanvasPage`, `TemplatePreviewModal` | Pass the resolved shape fill-image URL, same as they do for image elements |

Without this, a shape filled from an uploaded asset renders blank on canvas, in share view, and in every export.

### Font preloading (required)

`collectCanvasDocumentGoogleFontFaces` (`src/lib/fonts.ts`) and the `ensureCanvasTextFontsLoaded` calls in `renderSlideCanvas` / `exportToPptx` currently filter `type === 'text'` only. They must also collect synthetic shape-text elements, otherwise a Google font picked for shape text renders correctly on canvas but falls back to a system font in exports.

Follow workspace rule: any visual field change must keep export in sync.

## Error handling / edge cases

| Case | Behavior |
|------|----------|
| `fillImage.src` fails to load | Keep fill/stroke/text; omit broken image (no hard crash) |
| Document has `text`/`fillImage` on non-whitelist kind | Render the data if present, but expose no edit UI. Rendering never checks the whitelist; only the inspector and double-click handler do. |
| Line-like shapes | Already outside whitelist; fill disabled as today |
| Gradient fill + fillImage | Both allowed: gradient under image |
| Shape too small for the text | Text clips to the content box; no auto-shrink and no shape auto-resize in v1 |
| Fill image natural size not loaded yet | Canvas paints a plain cover fit, then swaps to the transform rect on load |
| `contain` fit or zoom below 1 | Image no longer covers the shape; the fill colour shows through around it |

## Testing

- Unit: `shapeSupportsRichContent` whitelist
- Unit: create / patch / clear `text` and `fillImage` on `ShapeElement`, including shallow-merge behavior for nested typography edits
- Unit: `shapeTextAsTextElement` content box + vertical alignment offsets per kind
- Unit: `collectAssetRefs` picks up `fillImage.src`; `mapElement` rewrites it
- Unit: font-face collection includes shape text families
- Component: inspector shows Fill Image + Text only for whitelist kinds
- Export: shape with fill color + fillImage + text draws in the documented order, and the async `drawShapeElement` / `resolveShapeData` paths resolve before encoding
- Canvas + export: fill image pan / zoom goes through `computeBackgroundDrawRect`, with the path branch drawing at a 0,0 origin

## Implementation touchpoints (expected)

- `src/lib/canvasModel.ts` — types, `shapeSupportsRichContent`, defaults, patch
- `src/lib/shapeText.ts` (new) — `shapeTextAsTextElement`, content-box insets
- `src/components/canvas/CanvasElementView.tsx` — double-click edit, text overlay, fill-image clip, generalized `displaySrc`
- `src/components/canvas/ShapeStyleFields.tsx` / `ElementInspector.tsx` — Fill Image + Text UI
- `src/components/canvas/BackgroundAssetPicker.tsx` — reuse as-is
- `src/lib/canvasExport.ts` — async `drawShapeElement` / `resolveShapeData` + call sites
- `src/lib/userAssets.ts` — `collectAssetRefs`, `mapElement`
- `src/lib/fonts.ts` — shape text font faces
- `src/pages/CanvasPage.tsx`, `src/pages/SharedCanvasPage.tsx`, `src/components/create/TemplatePreviewModal.tsx` — pass resolved fill-image URL
- Tests next to the above modules

## Out of scope follow-ups

- Expand whitelist to the remaining closed kinds (`ring`, `flower`, `gear`, `semicircle`)
- Fill Image crop handles / brightness / blur / vignette adjustments
- Path-aware text insets for speech / cloud
- Underline / strikethrough / curved text inside shapes
