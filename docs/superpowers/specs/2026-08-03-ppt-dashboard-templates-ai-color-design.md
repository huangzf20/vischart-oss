# PPT Dashboard Templates + AI Color Fill

Author: Mike  
Date: 2026-08-03  
Status: Implemented (2026-08-03)

## Goal

Redesign all 12 PPT layout template seeds (`ppt-16-9-*`, `ppt-4-3-*`) to follow an English-adapted **dashboard / card** paradigm (from Chinese PPT reference screenshots), and extend the compose fill pipeline so **colors and chart palettes are chosen by AI** from the user prompt + selected style—not baked into templates as brand theme.

## Requirement alignment (Mike)

1. **Template owns structure + generation guidance**
   - Locked: position/size (`frame`), typography (`fontFamily` / `fontSize` / `fontWeight` / `align`), `zIndex`, `shapeKind` / `radius`, chart allow-lists / slots
   - Guidance: per-component `hint` for anything AI must fill
   - Not a brand theme sheet: colors for dynamic components come from AI (or neutral fallback)

2. **Dynamic content is AI-filled with page plan context**
   - AI fill input always includes: `userPrompt`, `style`, page intro fields (`description` / headline / etc.), `page.data`, and each dynamic component’s `hint`
   - **`static` content remains supported** — fixed copy, fixed shape fills, solid backgrounds, etc. skip AI and map as-is
   - Dynamic components: AI returns content **and** colors/palette as specified below; omit → neutral defaults (no page abort)

## Decisions (from brainstorming)

| Topic | Choice |
|---|---|
| Scope | All 12 PPT seeds |
| Theme ownership | AI fill decides colors for **dynamic** styled fields from `userPrompt` + `style` |
| Fill coverage | Text color, shape fill/stroke, chart palette, background color or image prompt (when dynamic) |
| Static content | Supported; not forced through AI |
| Typography / geometry in template | Kept (not only frame + hint) |
| AI miss / fail colors | Neutral runtime defaults (no page abort) |
| Approach | Extend fill contract + rewrite PPT seeds (not whole-page theme object) |
| Non-PPT seeds | Unchanged for now (schema stays backward compatible) |

## Out of scope

- Bulk de-coloring / migrating Instagram, Facebook, Print, YouTube, TikTok seeds
- Whole-page `{ surface, ink, accent }` theme object
- Icon libraries, drop shadows (unless canvas already supports them)
- DB migrate / seed execution (operator runs locally)

## Fill contract

Geometry, font family/size/weight, align, frames, zIndex, shapeKind, radius remain template-owned.

### AI fill fields (additions)

| Component type | Existing | Add |
|---|---|---|
| `text` | `text` | optional `color` (hex) |
| `shape` | — (new entry type) | `fill` (hex), optional `stroke` (hex) |
| `chart` | chartType, dataIndex, title, seriesLabel | optional `palette` (1–5 hex) |
| `background` | `prompt` (image) | optional solid `color` / `gradient` when not using image |
| `image` | `prompt` | unchanged |

### Mapper resolution order

For each styled property:

1. AI fill value if present and valid hex  
2. Else template static value if present (legacy seeds)  
3. Else neutral default:
   - Text ink: `#1F2937`
   - Shape card fill: `#FFFFFF`
   - Shape accent/rail (no fill from AI): `#D1D5DB`
   - Background: `#EEF2F6`
   - Chart palette: `buildPalette(DEFAULT_PROJECT_ACCENT)`

### Prompt rules

- Pass `userPrompt`, style label, full page plan intro + `page.data`, and `hint` per dynamic component (already mostly in user JSON; keep/strengthen).
- Only list **dynamic** component ids for the model; static components are omitted from the fill request.
- System prompt must **require** cohesive colors from request + style for dynamic color fields, projection contrast, English-readable hierarchy.
- Remove “never invent colors” for fill output fields that now include color/palette.
- Keep “never invent/change positions, sizes, fonts”.
- Shape: geometry always from template; fill/stroke from AI when that shape is dynamic (or static value / neutral default).

### Schema notes

- `LayoutContentFillSchema`: add optional color fields; add `type: "shape"` entry.
- `layoutTemplateSchema`: `text.color` optional; shape may omit fill (AI or default supplies it). Preview may use neutral placeholder fills in seeds for HTML preview only.
- Deterministic fill fallback must include neutral colors so offline/dev paths still paint cards.

## PPT layout paradigm (English dashboard)

Abstracted from references; adapted away from dense Chinese copy:

- Modular **cards**: rounded `rect` shapes under charts/text blocks
- **Title rail**: small vertical/square accent shape + left-aligned English headline (wider title boxes than CN layouts)
- **KPI blocks**: large stat + short label; optional numbered circle/pill composites (`shape` under `text`, higher text `zIndex`)
- Title-safe margins ~5–7%
- Body copy left-aligned; avoid equal three-column icon catalogs
- Capability rules unchanged: scalarCount 2 / 1 / 0 for 1 / 2 / 3 charts; dynamic image background only on `marketing-1chart` and `business-3chart`
- `projectType: "deck"`; fonts: business → IBM Plex Sans; marketing → Sora / DM Sans

### ppt-16-9 (1920×1080)

| id | Structural fingerprint |
|---|---|
| `ppt-16-9-business-1chart` | KPI masthead: top dual KPI cards + title rail; wide evidence chart card below |
| `ppt-16-9-business-2chart` | Split briefing: left primary chart card; right numbered point cards + secondary chart |
| `ppt-16-9-business-3chart` | Command deck: title rail; L-shaped three chart cards; dynamic image bg |
| `ppt-16-9-marketing-1chart` | Spotlight claim: title pill + dual proof cards; wide stage chart; dynamic image bg |
| `ppt-16-9-marketing-2chart` | Offset cascade: tall left chart card; right upper chart + lower copy card |
| `ppt-16-9-marketing-3chart` | Uneven triptych: wide lead chart card + two narrow support cards (not equal thirds) |

### ppt-4-3 (1024×768)

Same intents as 16:9, re-stacked for 4:3 (tighter vertical rhythm, not a scaled clone):

| id | Structural fingerprint |
|---|---|
| `ppt-4-3-business-1chart` | Stack brief: title rail → dual KPI strip → full-width chart card |
| `ppt-4-3-business-2chart` | Over-under: two full-width chart cards with mid KPI/caption band |
| `ppt-4-3-business-3chart` | T-frame: wide top chart + bottom pair; dynamic image bg |
| `ppt-4-3-marketing-1chart` | Corner punch: top-left claim + stacked KPI cards; lower wide chart; dynamic image bg |
| `ppt-4-3-marketing-2chart` | Ribbon split: left copy + short chart; right near-full-height tower chart |
| `ppt-4-3-marketing-3chart` | Deck index: left numbered index rail + right three horizontal chart bands |

## Implementation touchpoints

1. `src/lib/generation/layoutContentSchema.ts` — color + shape fill entries  
2. `src/lib/generation/layoutTemplateSchema.ts` — optional text color; shape fill optional  
3. `src/lib/generation/layoutPrompts.ts` — color instructions; describe fillable shapes  
4. `src/lib/generation/fillLayoutContent.ts` — normalize/validate colors; deterministic neutrals  
5. `src/lib/generation/mapLayoutToCanvas.ts` — fill → template → default; chart palette from fill  
6. Rewrite `src/lib/generation/templateSeeds/ppt-*.json` (12 files)  
7. Tests for schema, mapper color precedence, seeds  
8. Refresh `tmp/layout-template-preview.html`  
9. Patch parent spec `2026-08-03-compose-layout-templates-design.md` where it says AI must not set colors / shapes are skip-only (shapes already mapped; color rule changes)

## Acceptance

- Related unit tests + `templateSeeds.test.ts` green  
- Each PPT seed includes at least one shape+text (or shape+chart) composite card pattern  
- Six fingerprints per size are structurally distinct  
- Chart/scalar/image-bg rules satisfied  
- Compose path applies AI colors when returned; neutrals when omitted; no “shape unsupported” warnings  

## Follow-ups (not this change)

- Migrate non-PPT seeds off hard-coded brand colors  
- Optional admin CRUD for templates  
- Richer shadow/card elevation if canvas gains support  
