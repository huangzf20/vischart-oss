# Editable Poster via Slot Protocol Design

**Date:** 2026-07-19  
**Author:** Mike  
**Status:** Implemented

## Problem

AI poster generation currently has two unsatisfactory paths:

1. **HTML-like DSL** — layouts feel rigid and page-like, not poster-like.
2. **Draft image → layer decomposition** — aesthetics depend on a low-res draft; structure is reverse-engineered by a VLM, so editability and layout fidelity are hard to control.

Industry leaders (Canva Design Model / Magic Layers, ByteDance CreatiPoster → Pippit, 美图拆图层, 稿定模板分层) converge on **structure-first or slot-locked editability**, not HTML DSL and not “guess layers from pixels” as the primary path.

## Goals

1. Prioritize **edit controllability** over maximum generative creativity.
2. Ship a first version where users can independently edit: **text, charts, hero image, and whole background**.
3. Allow free visual generation for atmosphere, but **bake decorations into the background** (not separate editable layers).
4. Make **Content Plan / source data** the sole source of truth for copy and chart values (no OCR-trusted text).
5. Evolve the existing pipeline (`CreationPlan` → layer plan → assets → canvas) with minimal disruption to the current canvas editor.

## Non-Goals

- Canva-grade Design Foundation Model training
- Magic Layers–style full image decomposition into arbitrary layers
- HTML/CSS/DOM-style DSL (flex/grid/padding trees)
- Splitting decorative ornaments, glows, or stickers into editable objects
- Per-slot AI regenerate UI in MVP (documented as a follow-up; local edit is enough for v1)
- SAM/matting hero extraction from a style-reference image in MVP

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Product priority | Edit controllability |
| Generation strategy | Free visual generation + locked editable slots |
| Editable surface (v1) | Text + chart(s) + hero + whole background replace |
| Decorations | Baked into background only |
| Structure source of truth | Slot Protocol (not draft image) |
| Draft / style image | Optional style reference or critic only; may be off in MVP |
| Text source | Content Plan / page data only |
| Chart source | Existing chart resolution from plan data |
| Industry alignment | CreatiPoster-style protocol-first, simplified to fixed slots |

## Architecture

```
① Content Plan              (keep: data, copy, theme prompt)
② Slot Protocol             (new: geometry + roles; not HTML)
③ Style Reference Image     (optional: aesthetics only)
④ Materialize slots
     · text  ← real copy + protocol styles
     · chart ← existing chart engine
     · hero  ← isolated subject generation
     · bg    ← color OR conditioned image (decorations baked in)
⑤ Compose → CanvasDocument  (existing canvas schema)
```

### Editable objects after generation

| Slot | User can | Not separately editable |
| --- | --- | --- |
| `background` | Replace / recolor / regenerate whole | Ornaments, lighting, textures (baked in) |
| `hero` | Move, scale, replace | — |
| `chart[]` | Edit data, type, position, size | — |
| `text[]` | Edit copy, font, color, align, position | — |

## Slot Protocol

Type name: `PosterSlotProtocol` (evolve from `PageLayerPlan`).

### Top level

```ts
type NormBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type PosterSlotProtocol = {
  version: 1;
  canvas: { width: number; height: number }; // or derive from artboard / aspectRatio
  background: BackgroundSlot;
  hero?: HeroSlot;       // 0..1
  charts: ChartSlot[];   // 0..N, hard cap 2
  texts: TextSlot[];     // role-based blocks
};
```

### Slots

```ts
type BackgroundSlot =
  | { kind: 'color'; color: string }
  | { kind: 'image'; prompt: string }; // atmosphere only; no text/charts/logos

type HeroSlot = {
  box: NormBox;
  subject: string;
  prompt: string; // isolated cutout, no text
  fit: 'contain' | 'cover';
};

type ChartSlot = {
  box: NormBox;
  dataIndex: number; // into CreationPagePlan.data (2D/3D only)
  chartType: ChartKind;
  title?: string;
  seriesLabel?: string;
};

type TextSlot = {
  box: NormBox;
  role: 'headline' | 'subheadline' | 'body' | 'stat' | 'caption';
  content: string; // must come from Content Plan — never OCR
  style: {
    fontFamily: string; // canvas font whitelist only
    fontSize: number;
    fontWeight: number;
    color: string;
    align: 'left' | 'center' | 'right';
  };
};
```

### Hard validation (fail → repair or fallback)

1. Every `box` fully inside canvas (`x+w ≤ 1`, `y+h ≤ 1`, coords in range).
2. Text must not cover the chart core region (chart box inset ~8% is forbidden for text).
3. Every `texts[].content` must resolve from Content Plan; else drop slot or use plan default.
4. Every `charts[].dataIndex` must point at a valid 2D/3D block; else drop chart.
5. Caps: `hero ≤ 1`, `charts ≤ 2`, `texts ≤ 8`.
6. `background.prompt` mentioning text/numbers/charts/logos → sanitize or force `kind: 'color'`.

### Explicitly excluded protocol fields

- flex / grid / margin / padding trees
- nested DOM-like groups
- arbitrary shape path lists
- OCR-derived copy fields
- open-ended stacks of decorative `vector` / `image` layers

## Materialize pipeline

Order:

1. Validated Slot Protocol
2. Render foreground silhouettes (text/chart/hero boxes) as conditioning mask
3. Generate background (skip AI when `kind: 'color'`)
4. Generate hero (isolated subject, transparent/clean cutout)
5. Resolve chart data → chart engine
6. Assemble text elements from plan copy + protocol style
7. `composePageSlide` → `CanvasDocument`

Optional parallel: style-reference image for prompt polish / critic scoring only.

### Per-slot rules

| Slot | Rule |
| --- | --- |
| Text | No image model; no OCR |
| Chart | Existing resolution path; invalid → drop + warning |
| Hero | Dedicated image call; failure → omit hero, page still succeeds |
| Background color | Direct hex; no image call |
| Background image | Conditioned on foreground mask; decorations baked in |

### Module mapping

| Stage | Current | New |
| --- | --- | --- |
| 2.1 draft | `generatePageDraft` | Optional `generateStyleReference`, or disabled in MVP |
| 2.2 layers | `analyzePageLayers(draft)` | `generateSlotProtocol(plan)` (image not required) |
| 2.3 assets | `generatePageAssets` | `materializeBackground` + `materializeHero`; text/chart skip image gen |
| 2.4 compose | `composePageSlide` | Keep; input becomes protocol + materials |
| Fallback | `fallbackLayout` | Keep as deterministic skeleton when protocol fails |

### Degradation

| Failure | Behavior |
| --- | --- |
| Protocol LLM / validation fail | `fallbackLayout` + warning |
| Background image fail | Solid color from theme |
| Hero fail | Omit hero |
| Chart resolve fail | Omit chart + warning |
| Style reference fail | Ignore; main path continues |

## Edit experience

### v1 (MVP)

- After generation, users edit text / chart / hero / background via the existing canvas inspector and tools.
- Layer panel exposes only these slot-backed objects.
- Changing copy or chart data is local and immediate (no regenerate).
- Replacing background or hero is a local asset swap (upload / library / optional regenerate later).

### Follow-up (not MVP)

- Regenerate background only (preserve other slots’ boxes and content)
- Regenerate hero only
- Full-page regenerate (re-run Content Plan → Protocol → Materialize)
- AI copy assist (“shorten headline”) and chart assist (“switch to pie”)

## Error handling & acceptance

### Errors

- Reuse existing codes where possible (`NO_INPUT`, `LLM_FAILED`, `IMAGE_FAILED`, `CHART_RESOLUTION_FAILED`, …).
- Partial materialization always yields an openable, editable page when Content Plan exists.
- Charts and numeric claims must not be invented by the image model.

### Acceptance criteria

1. Edit headline / chart data applies instantly locally without regeneration.
2. Replacing background does not scramble text or chart positions.
3. Replacing hero does not re-run protocol or other slots.
4. Layout quality no longer depends on draft-image text legibility.
5. Compared with draft-decomposition, warnings should describe slot failures, not “could not read draft”.

## Testing

- Protocol validation: OOB boxes, bad `dataIndex`, over-cap slots, dirty bg prompts
- Materialize degradation: bg/hero failures still produce editable documents
- Compose: element kinds/counts match protocol slots
- Regression: sample-data warning when no dataset attached
- Font whitelist enforcement on text styles

## Migration notes

- Prefer evolving `PageLayerPlan` → `PosterSlotProtocol` over a parallel dead type.
- Collapse open `image`/`vector` layer lists into optional single `hero`.
- Keep `fallbackLayout` behavior for reliability (as slot fallback, not draft fallback).
- **Delete** the draft-image path and old draft→layer decomposition (no feature-flag keep):
  - Remove `draftImage.ts`, `designPrompt.ts`, draft debug save in `runPipeline`
  - Remove `DESIGNER_SYSTEM_PROMPT` / `buildDesignPromptUserPrompt` / `buildLayerPlan*` draft prompts
  - Remove `analyzePageLayers` multimodal draft analysis and `PageLayerPlan` open `image`/`vector` stacks
- There is no separate HTML/CSS DSL module left on this branch; do not reintroduce one.
- Style-reference image is **out of MVP** (optional later). Do not keep draft generation as a proxy for it.
- Background “conditioning” in MVP = prompt-enforced negative space from slot boxes (current `generateImage` has no mask/I2I). True mask conditioning is a follow-up.

## Open follow-ups (out of v1 scope)

- SAM-based hero cutout from style reference
- Multi-hero or illustration packs
- Template-skeleton mode as an alternate high-stability path
- Animated posters (layered FG + motion BG)
