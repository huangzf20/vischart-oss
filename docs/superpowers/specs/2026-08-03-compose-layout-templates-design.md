# Compose Layout Templates Design

**Date:** 2026-08-03  
**Author:** Mike  
**Status:** Draft for review  

## Goal

Stabilize AI compose page layout quality for posters by replacing per-page LLM layout generation with:

1. A fixed **layout template schema** (JSON)
2. **Rule-based template selection**
3. **AI content fill** constrained by each component’s type and rules
4. Mapping into the existing **canvas document** model

Primary pain addressed: unstable layouts (overlap, poor whitespace) from free-form slot protocols.

## Non-goals (v1)

- Full constraint/reflow layout engine
- Deck (`projectType: 'deck'`) template library (schema supports it; runtime focuses on poster)
- ~~Runtime support for `shape` components~~ — supported for static composites (badge/pill/rail under text)
- In-app admin CRUD page for templates (planned later; v1 maintains rows via seed script / Supabase dashboard)

## Pipeline

```
GenerateInput + files
        │
        ▼
CreationPlan (LLM)          ← page metrics, theme copy; page count rules below
        │
        │  for each page
        ▼
Template Matcher (rules)    ← aspect ratio, chart count, scalar count
        │
   hit  │  miss
        ▼     ▼
  catalog   AI generates LayoutTemplate (same schema)
  template
        │
        ▼
Content Filler (LLM)        ← only dynamic components; static kept as-is
        │
        ▼
Asset materialization       ← dynamic background/image prompts → image gen
        │
        ▼
Canvas Mapper               ← LayoutTemplate + fill + assets → CanvasSlide
        │
        ▼
CanvasDocument
```

Replace the current per-page `generateSlotProtocol` layout path. Reuse ingest, creation plan, image generation, and canvas element constructors where possible.

## Page count and credits

| User choice | Plan behavior | Credits |
|-------------|---------------|---------|
| Explicit `N` | Generate exactly `N` pages | Reserve/charge for `N` pages (`composeReservedPages(N)`) |
| `auto` | Plan from content with hard cap **1…6** pages | Settle on **actual** page count; keep current reserve-1 + workflow settlement unless changed later |

`normalizeCreationPlan` must enforce the auto cap of 6 and the exact-N path.

## Page narrative

Each `CreationPagePlan` carries a required `description`: 2–4 sentences of prose stating what the page is about, in the user's output language. It is distinct from the existing fields:

| Field | Meaning |
|-------|---------|
| `prompt` | Design/theme direction for imagery and mood |
| `description` | **New.** What the page says — the narrative the fill step turns into title, subtitle, body and captions |
| `headline` / `subheadline` / `coreMessage` | Optional short labels the planner may emit; used for UI and deterministic fallbacks |

The content fill prompt receives `description` alongside the page data so titles and body copy are grounded in the page's story rather than re-derived from raw numbers. The deterministic fallback uses it for `body`-role text.

## Template storage (database)

**Decision:** v1 stores templates in Supabase. The compose pipeline loads candidates from DB at runtime (service role). No filesystem template catalog in production.

### Table: `public.layout_templates`

| Column | Type | Notes |
|--------|------|--------|
| `id` | `text` PK | Stable template id (e.g. `poster-kpi-1chart-4x5`) |
| `version` | `integer` not null | Schema/document version; start at `1` |
| `name` | `text` not null | Human label |
| `project_type` | `text` not null | `'poster' \| 'deck'`; check constraint |
| `artboard_width` | `integer` not null | Fixed px |
| `artboard_height` | `integer` not null | Fixed px |
| `aspect_ratio` | `double precision` not null | `width / height`, denormalized for matcher |
| `chart_count` | `integer` not null | Denormalized from capabilities / bindings |
| `scalar_count` | `integer` not null | Denormalized from capabilities / bindings |
| `tags` | `text[]` | Optional |
| `document` | `jsonb` not null | Full `LayoutTemplate` body (components + content modes, etc.) |
| `enabled` | `boolean` not null default true | Soft disable without delete |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

Indexes (matcher hot path):

- `(project_type, enabled, chart_count)` 
- optional `(project_type, enabled, aspect_ratio)` if useful

### Access model

Templates are **read-only for the app; write-only for admins.**

| Actor | Path | Allowed |
|-------|------|---------|
| Generation pipeline | service role | select |
| Frontend | `GET /api/layout-templates` (server, service role) | list enabled templates |
| Admin | seed script / Supabase dashboard; later an admin page backed by a service-role API | insert / update / delete |

RLS:

- Enable RLS with **no policies at all** — the table is unreachable with the anon key
- The frontend never queries Supabase directly for templates; it calls the server endpoint, which uses the service role and returns only `enabled = true` rows
- Admin CRUD is out of scope for v1. When the admin page lands it calls service-role endpoints, never the client Supabase key.

### Read endpoint

`GET /api/layout-templates` — signed-in users only, returns enabled templates for browsing:

```json
{ "items": [{ "id": "...", "name": "...", "projectType": "poster", "artboard": { "width": 720, "height": 900 }, "capabilities": { "chartCount": 1, "scalarCount": 3 }, "tags": ["kpi"] }] }
```

Optional `projectType` query parameter filters the list. The full `document` is omitted from the list payload; the generation pipeline reads it directly from the database.

### Load + validate

1. Query `enabled = true` and `project_type` matching the plan (v1: `poster`)
2. Optionally prefilter `chart_count = chartNeed` in SQL
3. Parse each `document` with Zod (`LayoutTemplate`); reject rows that fail or whose denormalized columns disagree with `document` (log + skip)
4. Run in-memory aspect/scalar ranking on the validated set

### Caching

Per-request load is fine for a small catalog. When the table grows, add a short-lived process cache (e.g. 60s TTL) or Edge Config later — not required for v1.

### Seeding

Initial poster templates shipped as a SQL migration `INSERT` (or one-off seed script using service role). Zod validation should run in CI/tests against the same JSON documents before they are inserted.

### AI-generated layouts

When the matcher misses, the LLM still emits a `LayoutTemplate` JSON for **this page only**. That ephemeral layout is **not** written back to `layout_templates` in v1 (avoid polluting the catalog). Optional later: curated promotion into DB.

## Template schema

Logical document shape (stored in `document` jsonb + mirrored columns). Validated with Zod whenever a row is loaded.

### Root

```ts
type LayoutTemplate = {
  id: string;
  version: 1;
  name: string;
  projectType: 'poster' | 'deck';
  artboard: { width: number; height: number }; // fixed px
  tags?: string[];
  /** Must match dataBinding-derived counts; must agree with DB denormalized columns */
  capabilities: {
    chartCount: number;
    scalarCount: number;
  };
  components: LayoutComponent[];
};
```

### Content mode

Every component has a content mode:

- `static` — use embedded value; **no AI fill**
- `dynamic` — AI produces content under type constraints; optional `hint`

### Components

Shared (except background):

- `id` — stable within template; fill results keyed by this
- `type`
- `frame: { x, y, width, height }` in template artboard pixels
- `zIndex?: number`
- `content: ContentMode`

| Type | v1 runtime | Notes |
|------|------------|--------|
| `background` | yes | No frame (full artboard). Static: color / gradient / image `src`. Dynamic: image `prompt`. |
| `text` | yes | `role`, font fields, `align`, `color`, optional `maxChars`, optional `dataBinding: { kind: 'scalar', slot: number }` |
| `chart` | yes | `allowedChartTypes: ChartKind[]`, optional `dataBinding: { kind: 'chart', slot: number }` |
| `image` | yes | `fit`, optional opacity. Static: `src`. Dynamic: `prompt` → image gen |
| `shape` | static or dynamic | Map to canvas shape; dynamic fill/stroke from AI; use under text for badge/pill/card composites |

Coordinates are absolute px relative to `artboard`. Mapper scales into the resolved user artboard:

```
scaleX = finalWidth / template.artboard.width
scaleY = finalHeight / template.artboard.height
```

v1 default: stretch to user artboard (non-uniform scale allowed).

### Example (excerpt)

```json
{
  "id": "poster-kpi-1chart-4x5",
  "version": 1,
  "name": "KPI + Chart",
  "projectType": "poster",
  "artboard": { "width": 720, "height": 900 },
  "capabilities": { "chartCount": 1, "scalarCount": 3 },
  "components": [
    {
      "id": "bg",
      "type": "background",
      "content": {
        "mode": "static",
        "value": { "kind": "color", "color": "#F5C542" }
      }
    },
    {
      "id": "title",
      "type": "text",
      "frame": { "x": 48, "y": 40, "width": 624, "height": 96 },
      "role": "headline",
      "fontSize": 48,
      "fontWeight": 800,
      "fontFamily": "Inter",
      "align": "left",
      "color": "#111111",
      "maxChars": 40,
      "content": { "mode": "dynamic", "hint": "Concise page title" }
    },
    {
      "id": "chart-0",
      "type": "chart",
      "frame": { "x": 48, "y": 320, "width": 624, "height": 480 },
      "allowedChartTypes": ["bar", "line", "area"],
      "dataBinding": { "kind": "chart", "slot": 0 },
      "content": { "mode": "dynamic" }
    }
  ]
}
```

## Template selection (rules, not LLM)

Per page inputs:

- User aspect ratio \(R_u\) from `GenerateInput` / resolved artboard
- `chartNeed` = count of 2D/3D data blocks on the page
- `scalarNeed` = count of scalar data blocks on the page

Candidates: DB rows with `enabled` and `project_type` matching the plan (v1: `poster`) that pass Zod validation.

### Algorithm

1. **Hard filter — chart count:** `capabilities.chartCount === chartNeed`. Eliminate non-matches.
2. **Aspect ratio distance:** \(d_{ar} = |\log(R_t / R_u)|\) (fallback to absolute diff if either ratio ≤ 0). Prefer smaller. If best \(d_{ar}\) exceeds threshold \(τ\) (default **0.15**), treat as no match.
3. **Scalar distance:** \(d_{scalar} = |scalarCount - scalarNeed|\`. Prefer smaller. Tie-break by stable template `id`.

### Outcomes

- Match → use catalog template
- No match → LLM generates a `LayoutTemplate` conforming to the same Zod schema, then continue to fill
- Layout generation failure → built-in default template + warning

### Edge cases

- `scalarNeed > scalarCount`: still allow nearest template; extra scalars omitted with warning
- `scalarNeed < scalarCount`: skip empty dynamic stat slots at map time (no empty text nodes)
- No charts and no scalars: only `chartCount === 0` copy-led templates; else AI layout

## Content fill

One LLM call per page (or batched later; v1 per page).

**Input:** page plan (including `description`), relevant `GenerateInput` fields (language, style), selected/generated template.

**Output:** fill payload keyed by component `id` for dynamic components only:

```ts
type LayoutContentFill = {
  components: Array<
    | { id: string; type: 'text'; text: string }
    | {
        id: string;
        type: 'chart';
        chartType: ChartKind;
        dataIndex: number;
        title?: string;
        seriesLabel?: string;
      }
    | { id: string; type: 'image'; prompt: string }
    | { id: string; type: 'background'; prompt: string }
  >;
};
```

### Constraints

- Must not alter geometry or static style fields from the template
- Text respects `role`, `maxChars`, `hint`, scalar bindings
- Chart `chartType` ∈ `allowedChartTypes`; `dataIndex` / binding slot must resolve against page data
- Dynamic image/background only emit prompts (no invented URLs)

### Fill failure

Deterministic fallback from page plan labels + data into dynamic slots (same spirit as current `fallbackLayout`), plus warning.

## Asset materialization

- Dynamic background image / dynamic image components → existing image generation path (reuse `pageAssets` / `imageGen` patterns)
- Static color, gradient, or `src` → no image model call

## Canvas mapping

Map filled template → `CanvasSlide` / `CanvasDocument`:

| Component | Canvas target |
|-----------|----------------|
| background static color/gradient | `slide.background.fill` |
| background image (static or generated) | `slide.background.image` |
| text | `TextElement` |
| chart | `ChartElement` from `page.data[dataIndex]` |
| image | `ImageElement` |
| shape | map static shape (badge/pill under text) |

Reuse existing helpers (`createDefaultTextElement`, chart construction, artboard resolution) where practical. Multi-page assembly follows current `composeCreationDocument` shape.

## Module layout (suggested)

```
supabase/migrations/YYYYMMDD_add_layout_templates.sql   # table + indexes + RLS + seed rows

src/lib/generation/
  layoutTemplateSchema.ts
  layoutTemplateCatalog.ts      # fetch from Supabase + Zod validate
  selectLayoutTemplate.ts       # matcher
  generateLayoutTemplate.ts     # AI fallback layout JSON (ephemeral)
  fillLayoutContent.ts          # AI content fill
  mapLayoutToCanvas.ts          # template + fill + assets → slide
  runPipeline.ts                # wire new page loop

api/_lib/ or server helpers for admin/service-role reads as needed
```

Unit tests may use in-memory template fixtures (same Zod schema) without hitting DB. Pipeline integration tests mock the catalog fetch.

Deprecate/stop calling `generateSlotProtocol` on the compose poster path once the new loop is green. Keep fallback utilities if useful for fill/layout defaults.

## Error handling

- Invalid / inconsistent DB rows: skip + log once per id/version
- Empty catalog or DB error: AI layout → built-in default template + warning
- Matcher miss → AI layout → default template
- Fill validation failure → deterministic fill
- Image gen failure → warning; text/chart still compose; background may use solid fallback

## Testing

- Unit: schema accept/reject, capabilities consistency, matcher ranking, aspect threshold, scalar/chart edge cases, frame scaling
- Unit: fill Zod validation (allowed chart types, maxChars)
- Unit/integration: catalog maps DB row → `LayoutTemplate`; rejects bad `document`
- Integration: one-page poster happy path with static yellow background + dynamic title + chart + optional image
- Credits: explicit N reserves N; auto clamps plan to ≤6 and settles on actual pages

## Rollout

1. Migration: `layout_templates` table + seed a small poster set (chartCount/scalarCount × common aspect ratios)
2. Ship catalog fetch + matcher + fill + mapper in the compose pipeline
3. Remove LLM slot-protocol layout from the poster path
4. Later: deck rows, optional admin UI for CRUD; seed templates may adopt shape+text badge composites

## Relation to current code

- Keep: `createCreationPlan`, ingest/profile, image gen, credits workflow, canvas model, Supabase admin client patterns
- Replace for poster compose layout: `generateSlotProtocol` + layout portion of `composePageSlide` driven by free-form boxes
- `PosterSlotProtocol` may remain temporarily as an internal adapter or be removed once mapper writes canvas directly
- Template source of truth: **`layout_templates` table**, not repo JSON files
