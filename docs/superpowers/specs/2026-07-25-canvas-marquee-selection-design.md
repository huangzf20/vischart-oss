# Canvas Marquee Selection Design

**Date:** 2026-07-25  
**Author:** Mike  
**Status:** Approved for planning

## Problem

The canvas already supports multi-select (`selectedElementIds`, Shift/Cmd/Ctrl click toggle, multi-element move/delete), but users cannot drag a selection rectangle on empty artboard space. That is a standard canvas affordance and the main gap for selecting groups of elements quickly.

## Goals

1. Drag on empty artboard space to draw a marquee and select intersecting elements
2. Live-update selection highlight while dragging
3. Modifier + marquee toggles hit elements against the pointerdown selection snapshot
4. Preserve click-empty → select artboard when movement stays under the existing drag threshold
5. Keep selection changes out of undo history (same as today’s click select)

## Non-Goals

- Containment-only hit mode, or a modifier to switch intersect ↔ contain
- Refactoring the full pointer interaction system into a controller
- Marquee starting from on top of an element
- Marquee while Pan mode is active
- Soft groups / selection frames beyond existing multi-select chrome

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Approach | Pure geometry helpers in `canvasMarquee.ts` + wire gestures in `CanvasPage` |
| Hit test | Axis-aligned bounding box (AABB) intersection, including rotated frames’ AABB |
| No modifier | Replace selection with hit ids |
| Shift / Cmd / Ctrl | Toggle each hit id against baseline selection at pointerdown |
| Feedback | Live preview via `setDocument` / `selectCanvasElements` during drag |
| Click vs drag | Reuse existing `DRAG_THRESHOLD`; below threshold → `selectArtboard()` |
| Pan mode | No marquee; pan behavior unchanged |
| Undo | Selection-only updates do not call `commitDocument` / drag history |
| DragState | Keep marquee in a separate `MarqueeState`; do not overload move/resize `DragState` |

## Interaction

1. Non-pan mode, `pointerdown` on artboard empty space **or stage grey area** → start pending marquee (capture pointer, record canvas origin via `pointerToCanvas` — may be outside artboard bounds — snapshot `selectedElementIds`, note additive from modifier keys). Do not clear selection yet.
2. `pointermove` past `DRAG_THRESHOLD` → activate marquee: show overlay rect; compute hits; apply replace or toggle; update `selectedElementIds` live; clear artboard-selected / editing as needed.
3. `pointerup` / cancel:
   - Never activated → `selectArtboard()` (current empty-click behavior)
   - Activated → keep current selection, clear `MarqueeState`
4. Pointer starts on an element → existing element drag/select path (`stopPropagation`); never enters marquee.
5. Pointer may leave the artboard during an active marquee (`setPointerCapture`); rect may extend outside; only in-artboard elements can be hit.

### Empty hit outcomes

- Replace mode, zero hits → clear element selection and select artboard
- Toggle mode, zero hits → selection unchanged

## State

Ephemeral UI state (not persisted on `CanvasDocument`):

```ts
type MarqueeState = {
  origin: { x: number; y: number }; // artboard coords
  current: { x: number; y: number };
  additive: boolean;
  baselineSelectedIds: string[];
};
```

Overlay rect is derived from `normalizeMarqueeRect(origin, current)`. Stroke width should compensate for `zoomScale` so the chrome stays visually ~1–2px on screen.

## Modules

### `src/lib/canvasMarquee.ts` (new, unit-tested)

| Function | Responsibility |
| --- | --- |
| `normalizeMarqueeRect(origin, current)` | Positive `{ x, y, width, height }` |
| `elementAxisAlignedBounds(frame)` | AABB for a possibly rotated `CanvasFrame` |
| `rectsIntersect(a, b)` | AABB intersection |
| `hitTestMarquee(rect, elements)` | Ids of elements whose AABB intersects the marquee |
| `resolveMarqueeSelection({ hitIds, baselineSelectedIds, additive })` | Final `selectedElementIds` (replace or toggle) |

### `src/pages/CanvasPage.tsx`

- Wire pending → active marquee on artboard empty pointer handlers
- Render marquee overlay inside the scaled artboard
- Call `selectCanvasElements` for live preview; no undo commit for selection-only updates

### CSS

- Minimal marquee overlay class (semi-transparent fill + border), zoom-compensated stroke

## Testing

`src/lib/canvasMarquee.test.ts`:

- Rect normalization for all drag directions
- Rotated frame AABB intersects / misses marquee as expected
- Replace selection returns hit ids only
- Toggle merges against baseline (add, remove, untouched outside hits)
- Zero hits: replace → `[]`; toggle → baseline unchanged

Manual acceptance:

1. Empty drag shows marquee; intersecting elements highlight live
2. Sub-threshold press on empty still selects artboard
3. Modifier marquee toggles hit elements
4. Rotated elements can be selected via AABB
5. Pan mode has no marquee
6. Undo does not revert selection-only marquee changes
7. Multi-select move/delete still work on marquee-produced selection

## Out of scope follow-ups

- Containment mode / Figma-style alt-drag contain
- Lasso (freeform) selection
