# Text Element Background Color Design

**Date:** 2026-07-12  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Canvas text elements only expose a text `color` in the inspector. Users need a background fill behind the text box (e.g. label pills, contrast blocks) without adding a separate shape.

## Goals

1. Add a background color control to the right of Color in text Properties
2. Background fills the entire text element bounding box (not glyph-tight highlight)
3. Default is no background (existing text unchanged)
4. Live canvas and export (PNG / JPEG / PPTX / thumbnails) stay in sync

## Non-Goals

- Glyph- or line-tight text highlight
- Corner radius / padding on the text background
- Separate stroke for the text background box
- Changing chart title / other non-`text` element backgrounds

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Scope | Full element rectangle fill |
| Field name | `backgroundColor?: string` on `TextElement` |
| Empty state | `undefined` or `'transparent'` → no fill |
| Color formats | Same as shape Fill: solid + gradient via `ColorPickerPopover` (`allowClear`, `allowGradient`) |
| UI layout | `fieldGrid two`: Color \| Background (mirror Shape Fill/Stroke) |
| Curved text | Draw background rect first, then curved glyphs |
| PPTX solid | Prefer native text fill/background when possible; gradient or curved → existing rasterize path |

## Model

```ts
export type TextElement = CanvasElementBase & {
  // ...existing fields...
  color: string;
  /** Optional box fill behind text. Absent or 'transparent' = no fill. */
  backgroundColor?: string;
  // ...
};
```

- Extend `CanvasElementPatch` with `backgroundColor?: TextElement['backgroundColor']`
- `createDefaultTextElement` does **not** set `backgroundColor` (transparent by default)

## Inspector

In `ElementInspector` text branch, replace the single Color field with:

```tsx
<div className={`${styles.fieldGrid} ${styles.two}`}>
  <div className={styles.field}>
    <span>Color</span>
    <ColorPickerPopover /* existing text color */ />
  </div>
  <div className={styles.field}>
    <span>Background</span>
    <ColorPickerPopover
      allowClear
      allowGradient
      label="Text background"
      onChange={(backgroundColor) => onChange({ backgroundColor })}
      placeholder={!bg || bg === 'transparent'}
      value={bg && bg !== 'transparent' ? bg : '#ffffff'}
    />
  </div>
</div>
```

Clear → `onChange({ backgroundColor: 'transparent' })` (same pattern as shape Fill).

## Canvas render

In `CanvasElementView` for `type === 'text'`:

- Apply `background` / paint style from `backgroundColor` on the text container (or an inner box that fills the element frame)
- Editing mode (`textarea`) keeps the same background so WYSIWYG holds
- Rotation already lives on the outer object; background rotates with the element

Helper: treat `!backgroundColor || backgroundColor === 'transparent'` as no paint (match shape fill).

## Export

Per `.cursor/rules/canvas-export-sync.mdc`:

1. **`drawTextElement` / curved draw** — if background is present and not transparent, `fillRect` (or gradient fill) over the element frame **before** drawing glyphs
2. **Thumbnails** — covered by the same `draw*` path
3. **PPTX**
   - Straight text + solid `backgroundColor`: add a filled rect shape under the text (same frame), then `addText` as today — avoids pptxgen text-fill quirks
   - Gradient background and/or curved text: rasterize-to-image (background included in the raster), same as curved text today

## Testing / verification

- Manual: set solid background → visible under text; clear → gone
- Manual: gradient background on straight and curved text
- Manual: export PNG and PPTX; background matches canvas
- Regression: text with no `backgroundColor` looks identical to before

## Out of scope follow-ups

- Background padding / radius
- Per-line highlight
