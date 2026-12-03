# Canvas Page Size Units & Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add artboard display units (px/mm/cm/in), shared DPI, cascading size presets, and sync FrameInspector width/height display with the same unit.

**Architecture:** Keep all geometry in pixels. Add `displaySettings` on `CanvasDocument` plus pure conversion/preset helpers. ArtboardInspector gains cascader + unit/DPI controls; FrameInspector reads the same settings for width/height only.

**Tech Stack:** React 19, TypeScript, Vitest, existing CSS modules / native selects / custom popover patterns.

---

### Task 1: Conversion helpers + tests

**Files:**
- Create: `src/lib/displayUnits.ts`
- Create: `src/lib/displayUnits.test.ts`

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from 'vitest';
import {
  physicalToPx,
  pxToPhysical,
  formatPhysicalValue,
  type DisplayDpi,
  type DisplayUnit,
} from './displayUnits';

describe('displayUnits', () => {
  it('leaves px unchanged', () => {
    expect(physicalToPx(1080, 'px', 96)).toBe(1080);
    expect(pxToPhysical(1080, 'px', 96)).toBe(1080);
  });

  it('converts inches at 96 dpi', () => {
    expect(physicalToPx(1, 'in', 96)).toBe(96);
    expect(pxToPhysical(96, 'in', 96)).toBe(1);
  });

  it('converts mm and cm at 96 dpi', () => {
    expect(physicalToPx(25.4, 'mm', 96)).toBe(96);
    expect(physicalToPx(2.54, 'cm', 96)).toBe(96);
  });

  it('scales with dpi', () => {
    expect(physicalToPx(1, 'in', 300)).toBe(300);
    expect(physicalToPx(210, 'mm', 300)).toBe(Math.round(210 * (300 / 25.4)));
  });

  it('formats display values', () => {
    expect(formatPhysicalValue(1080, 'px')).toBe(1080);
    expect(formatPhysicalValue(96, 'in', 96)).toBe(1);
  });
});
```

- [ ] **Step 2: Implement helpers**

```ts
export type DisplayUnit = 'px' | 'mm' | 'cm' | 'in';
export type DisplayDpi = 96 | 150 | 300;

const UNITS_PER_INCH: Record<Exclude<DisplayUnit, 'px'>, number> = {
  in: 1,
  cm: 2.54,
  mm: 25.4,
};

export function physicalToPx(value: number, unit: DisplayUnit, dpi: DisplayDpi): number {
  if (unit === 'px') return Math.round(value);
  return Math.round(value * (dpi / UNITS_PER_INCH[unit]));
}

export function pxToPhysical(px: number, unit: DisplayUnit, dpi: DisplayDpi): number {
  if (unit === 'px') return px;
  return px * (UNITS_PER_INCH[unit] / dpi);
}

export function formatPhysicalValue(px: number, unit: DisplayUnit, dpi: DisplayDpi = 96): number {
  const raw = pxToPhysical(px, unit, dpi);
  if (unit === 'px') return Math.round(raw);
  return Math.round(raw * 100) / 100;
}
```

- [ ] **Step 3: Run tests — expect PASS**

Run: `npx vitest run src/lib/displayUnits.test.ts`

---

### Task 2: Preset catalog + match helpers

**Files:**
- Create: `src/lib/artboardPresets.ts`
- Create: `src/lib/artboardPresets.test.ts`

- [ ] **Step 1: Define catalog from spec** (groups: Instagram, TikTok, Facebook, YouTube, 演示文稿, Print)

```ts
export type ArtboardPreset = {
  id: string;
  label: string;
  group: string;
} & (
  | { kind: 'px'; width: number; height: number }
  | { kind: 'physical'; width: number; height: number; unit: 'mm' | 'cm' }
);

export const ARTBOARD_PRESET_GROUPS: { id: string; label: string; presets: ArtboardPreset[] }[];

export function resolvePresetSize(preset: ArtboardPreset, dpi: DisplayDpi): { width: number; height: number; displayUnit: DisplayUnit };

export function findMatchingPreset(size: { width: number; height: number }, dpi: DisplayDpi, displayUnit: DisplayUnit): ArtboardPreset | null;
```

- [ ] **Step 2: Tests for Print A4 @ 96/300 and Custom mismatch**
- [ ] **Step 3: Run tests — expect PASS**

---

### Task 3: Persist displaySettings on CanvasDocument

**Files:**
- Modify: `src/lib/canvasModel.ts`

- [ ] **Step 1: Add types and defaults**

```ts
export type CanvasDisplaySettings = {
  displayUnit: DisplayUnit;
  dpi: DisplayDpi;
};

export const DEFAULT_DISPLAY_SETTINGS: CanvasDisplaySettings = {
  displayUnit: 'px',
  dpi: 96,
};

export type CanvasDocument = {
  // ...existing
  displaySettings?: CanvasDisplaySettings;
};
```

- [ ] **Step 2: Normalize invalid/missing settings in `normalizeCanvasDocument`**
- [ ] **Step 3: Add `updateDocumentDisplaySettings(document, settings)`**

---

### Task 4: ArtboardInspector UI (unit, DPI, cascader)

**Files:**
- Modify: `src/components/canvas/ArtboardInspector.tsx`
- Modify: `src/components/canvas/ArtboardInspector.module.css`
- Create: `src/components/canvas/ArtboardPresetCascader.tsx` (optional if kept inline)

- [ ] **Step 1: Extend props with `displaySettings`, `onDisplaySettingsChange`**
- [ ] **Step 2: Width/Height show converted values; shared unit select; DPI when physical**
- [ ] **Step 3: Cascader popover applying presets per spec**
- [ ] **Step 4: Visual smoke in browser (manual)**

---

### Task 5: FrameInspector width/height unit sync

**Files:**
- Modify: `src/components/canvas/FrameInspector.tsx`
- Modify: `src/pages/CanvasPage.tsx` (`updateFrameNumber` for width/height conversion)

- [ ] **Step 1: Pass `displaySettings` into FrameInspector**
- [ ] **Step 2: Labels `width (mm)` etc.; convert display/edit for width/height only**
- [ ] **Step 3: x/y/rotation unchanged**

---

### Task 6: Wire CanvasPage persistence

**Files:**
- Modify: `src/pages/CanvasPage.tsx`

- [ ] **Step 1: Derive `displaySettings` from document with defaults**
- [ ] **Step 2: Pass to ArtboardInspector + FrameInspector; commit via `updateDocumentDisplaySettings`**
- [ ] **Step 3: Run `npx vitest run src/lib/displayUnits.test.ts src/lib/artboardPresets.test.ts` and `npm run build`

---

## Spec coverage

| Spec item | Task |
| --- | --- |
| Unit conversion | 1 |
| Preset catalog + apply | 2, 4 |
| displaySettings model | 3 |
| ArtboardInspector UI | 4 |
| FrameInspector sync | 5 |
| Persistence / page wiring | 6 |
