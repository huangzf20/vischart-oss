# Project Type from Artboard Preset Design

**Date:** 2026-08-03  
**Author:** Mike  
**Status:** Approved — implementing  


## Goal

Unify `projects.type` (and generation / layout-template `projectType`) with the canvas artboard preset **group** catalog, so plaza filters and project classification match what the user picks in the artboard preset cascader.

Custom (non-catalog) sizes use `others`.

## Decisions (locked)

1. **Full unification** — persisted projects, generation schemas, layout template catalog, and plaza filters all use the same enum (not a dual poster|deck internal type).
2. **Layout templates expand in lockstep** — `layout_templates.project_type` uses the same enum; selection matches exact type (no poster-bucket fallback for social/print).
3. **PPT id** — store `presentation` (artboard group id). UI label remains “PPT”. Legacy DB/API value `deck` migrates to `presentation`.

## Enum

```ts
type ProjectType =
  | 'poster'
  | 'presentation'
  | 'print'
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'youtube'
  | 'others';
```

Labels for filters / UI (aligned with `ARTBOARD_PRESET_GROUPS` + Others):

| value | label |
|-------|-------|
| poster | Poster |
| presentation | PPT |
| print | Print |
| instagram | Instagram |
| tiktok | TikTok |
| facebook | Facebook |
| youtube | YouTube |
| others | Others |

## Derivation rule

Given artboard pixel size + document DPI:

1. `findMatchingPreset(size, dpi)` (exact width/height match against catalog).
2. If matched → `preset.group` as `ProjectType` (group ids already match the enum except `others`).
3. If not matched → `'others'`.

Shared helper (e.g. `projectTypeFromArtboard` / `projectTypeFromDocument`) lives next to artboard presets so generate, canvas persist, and workflow reuse one path.

### When to write `type`

| Moment | Behavior |
|--------|----------|
| Compose → create generation project | Derive from selected artboard (preset or custom px). Stop using `pageCount === 1 ? poster : deck`. |
| Generation workflow completes | Re-derive from final canvas document artboard and update `projects.type`. |
| Canvas save / persist project document | Re-derive from saved document and upsert `type`. |
| Blank / manual project create | Default artboard → usually `poster`; if user later changes size, save updates `type`. |

## Data migration

### SQL

1. Drop/replace check constraints on:
   - `projects.type` (`poster` \| `deck` → new set)
   - `layout_templates.project_type` (same)
2. Data rewrite: `update … set type = 'presentation' where type = 'deck'` (and same for `layout_templates.project_type`).
3. Do **not** invent a separate `artboard_group` column.

### Template seeds

Rewrite each seed JSON `projectType` from its artboard / filename family, e.g.:

- `ppt-*` → `presentation`
- `print-*` → `print`
- `ig-*` → `instagram`
- `tiktok-*` → `tiktok`
- `fb-*` → `facebook`
- `yt-*` → `youtube`
- `poster-*` → `poster`

Re-seed or SQL-update already-loaded `layout_templates` rows so catalog queries by new types return the right templates.

## Generation / code impact

- Zod / TS unions: `creationPlanSchema`, `layoutTemplateSchema`, `Generate` types, catalog loader `.eq('project_type', …)`.
- Branches that meant “PPT deck layout” become `type === 'presentation'` (thumbnail defaults, initial canvas chrome, image base sizes that keyed off `deck`).
- Plaza: `PlazaTypeFilter = 'all' | ProjectType`; options = All + enum labels; list filter `eq('type', value)`.
- Workspace project filters / counts that assumed only poster|deck must include the new values (or map presentation as the old “decks” bucket if UI still shows two buckets — prefer listing by new types or keep “PPT” as presentation-only).

## Non-goals

- Changing artboard preset pixel definitions
- Per-preset (e.g. `ig-reel` vs `ig-post`) type granularity — type is **group** level only
- Auto-classifying near-miss custom sizes into a group (exact match only; else `others`)

## Test plan

- Unit: preset size → group; unknown size → `others`; `deck` parse/migrate helpers if any
- Unit: plaza `parsePlazaTypeFilter` accepts full enum
- Seed schema validation after projectType rewrite
- Manual: Compose with Instagram preset → project.type `instagram`; custom size → `others`; plaza filter isolates them
- Manual: legacy `deck` row after migration reads as PPT / `presentation`

## Open follow-ups (out of scope unless needed)

- Workspace home “posters vs decks” stats copy may need a broader breakdown later
- Layout template AI fallback prompts should mention the expanded `projectType` vocabulary
