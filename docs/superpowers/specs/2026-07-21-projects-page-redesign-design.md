# Projects Page Redesign

**Date:** 2026-07-21  
**Author:** Mike  
**Status:** Approved

## Goal

Rebuild the Projects page into a focused project list: keep the shared app chrome (grid background + `AppTopbar`), show thumbnail cards with search and server-side pagination, and support create-blank, AI Compose, copy, and soft-delete.

## Non-goals

- Real canvas screenshot thumbnails (keep decorative `ThumbnailContent`)
- Trash / restore UI (soft-delete only; no recycle bin this round)
- Type filters (poster/deck), templates gallery, stats hero, sidebar, right-rail preview
- Hard delete of storage objects

## Page structure

Align with Create / Charts:

```
┌─────────────────────────────────────────┐
│ AppTopbar (Compose / Projects / Charts) │
├─────────────────────────────────────────┤
│ Search │ [Create blank] [AI Compose]    │
├─────────────────────────────────────────┤
│ Card grid                               │
├─────────────────────────────────────────┤
│ Pagination (12 per page)                │
└─────────────────────────────────────────┘
```

- Background: existing light grid (same as Create page)
- Remove: sidebar, hero compose card, project stats, templates section, right column
- Search: fuzzy match on project `name`, debounce ~300ms, resets to page 1
- **Create blank** → create project + blank canvas document, open canvas immediately
- **AI Compose** → navigate to existing Create page

## Data model

### Migration

Add to `public.projects`:

```sql
page_count integer not null default 1
```

Existing rows default to `1`; corrected on next save.

### Types

`WorkspaceProject` gains `pageCount: number`.  
“AI generated” is derived from `source === 'ai'`.

### List API

```ts
listProjects({ query?: string; page: number; pageSize: number })
  → { items: WorkspaceProject[]; total: number; page: number; pageSize: number }
```

Rules:

- Exclude `status = 'trashed'`
- Optional `name ilike '%query%'`
- Order by `edited_at desc`
- Supabase `range` + `count: 'exact'`
- Default `pageSize = 12`

### Write `page_count`

On create blank, AI generation complete, and canvas save: set `page_count` from slide/page count of the canvas document (`slides.length` or equivalent).

### Mutations

| Action | Behavior |
|--------|----------|
| `trashProject(id)` | Soft delete: `status = 'trashed'`. Confirm in UI. After success, refresh current page; if page becomes empty and `page > 1`, go to previous page. |
| `duplicateProject(id)` | New project row + copy canvas JSON in storage. Name = `{original} (Copy)`. Keep `source`, `type`, `accent`, `thumbnail`, `page_count`. Stay on Projects page and refresh list. |

## Card UI

Each card shows:

- Decorative thumbnail (existing styles / `ThumbnailContent`)
- Name
- `{pageCount} pages`
- Last updated (`editedAt` relative string)
- AI badge when `source === 'ai'`
- Copy and Delete actions (stop propagation so they do not open the project)

### Status behavior

| Status | Open | Copy | Delete |
|--------|------|------|--------|
| `draft` / `exported` | Yes | Yes | Yes (confirm) |
| `generating` | No (show progress overlay; keep job subscription) | Yes | Yes (confirm) |
| `failed` | No | Yes | Yes (confirm) |
| `trashed` | Not listed | — | — |

## Empty / error states

- No projects at all: short empty copy + Create blank / AI Compose CTAs
- Search with zero hits: “No projects match …”
- List load failure: inline error + retry

## Component / file impact (expected)

- Redesign `ProjectWorkspace` (+ CSS) to AppTopbar shell + toolbar + grid + pager
- Extend `ProjectCard` for pages, AI badge, copy/delete
- Extend `projectStore` / `projectCatalog` for pagination, `pageCount`, trash, duplicate
- New migration for `page_count`
- Wire create/save paths to persist `page_count`
- Update `App.tsx` props if list ownership moves into the page (prefer page-owned fetch for pagination; parent may still track generating projects for canvas routing)

## Testing

- `listProjects` pagination + name filter + total count
- `page_count` written on persist / canvas save
- `trashProject` sets `trashed` and drops from list
- `duplicateProject` copies metadata + document path content and appends ` (Copy)`

## Success criteria

1. Projects page matches Create/Charts chrome; no old dashboard chrome.
2. Users can search by name, paginate, open, create blank, go to AI Compose.
3. Cards show name, pages, updated time, AI flag, copy, delete.
4. Copy stays on list with a duplicated project; delete soft-trashes after confirm.
