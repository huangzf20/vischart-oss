# Images Infinite Scroll Pagination Design

**Date:** 2026-07-28  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Left **Images** (`UnsplashAssetSearch`) only loads Unsplash page 1 (20 items) and never fetches further pages. **My** assets (and Upload / AI Images grids that share `listUserAssets`) load the full list in one query with no pagination. Users cannot scroll to load more photos, illustrations, or personal assets.

## Goals

1. Photos / Illustrations: scroll near the bottom → load next Unsplash page and append
2. My / Upload / AI Images: same infinite-scroll UX backed by a paginated `listUserAssets` API
3. Background asset picker (wide layout) inherits the same behavior via shared `UnsplashAssetSearch`
4. Reset to page 1 when the search query or asset tab/source changes
5. Clear loading / error feedback while fetching additional pages

## Non-Goals

- Virtualized lists / windowing for masonry
- Explicit “Load more” buttons as the primary interaction (Icons may keep its own pattern)
- OpenMoji / Iconify pagination (not under Images)
- Changing Unsplash `perPage` defaults beyond what pagination needs
- Server REST wrapper for user assets (client continues to query Supabase; pagination lives in `listUserAssets`)

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Interaction | Infinite scroll via bottom sentinel + `IntersectionObserver` |
| Observer root | Nearest scrollable ancestor (`getScrollParent`); compact = LeftToolPanel `.content`, wide = internal overflow container |
| Unsplash | Existing `searchUnsplashPhotos({ page, perPage })` + `totalPages`; append on success |
| User assets API | Change `listUserAssets` to paginated result shaped like `listProjects` |
| Page size | Default `20` for Unsplash and user assets |
| Signed URLs | `resolveUserAssetDisplayUrls` runs per fetched page of items |
| Upload / AI | Update LeftToolPanel grids to paginated infinite scroll (same list API) |
| Failure | Show error; allow retry on next sentinel intersection |
| Deduping | Guard with `loadingMore` / request generation so overlapping fetches do not double-append |

## Data layer

### `listUserAssets`

Replace the all-rows return with:

```ts
type ListUserAssetsParams = {
  page?: number;
  pageSize?: number;
  source?: UserAssetSource;
};

type ListUserAssetsResult = {
  items: UserAssetRecord[];
  page: number;
  pageSize: number;
  total: number;
};
```

Implementation mirrors `listProjects`:

- `page = max(1, page ?? 1)`, `pageSize = max(1, pageSize ?? 20)`
- `select(USER_ASSET_SELECT, { count: 'exact' })`
- filter `user_id`, optional `source`
- `order('created_at', { ascending: false })`
- `.range((page - 1) * pageSize, page * pageSize - 1)`
- return `{ items, page, pageSize, total: count ?? 0 }`

Callers that previously expected `UserAssetRecord[]` must use `.items` (and wire pagination).

### Unsplash

No API shape change. Keep `page` / `totalPages` / `photos`. Client tracks `page` and `hasMore = page < totalPages`.

## UI / components

### Shared scroll helpers

Small utilities (new module under `src/lib/` or `src/components/canvas/`):

- `getScrollParent(node: Element): Element | null` — walk ancestors for scrollable overflow
- Optional thin hook or effect helper: observe sentinel with `{ root, rootMargin: '120px 0px' }`, invoke `onLoadMore` when intersecting and `hasMore && !loadingMore`

Pattern already proven in `FontFamilyPicker` (sentinel + observer with explicit `root`).

### `UnsplashAssetSearch`

State per remote list:

- Photos / Illustrations: `photos`, `page`, `totalPages` / `hasMore`, `loading`, `loadingMore`, `error`
- My: `myAssets`, `page`, `total`, `hasMore`, `loading`, `loadingMore`, `myError`

Behavior:

1. Initial / reset fetch: replace list, `page = 1`
2. Load more: append, increment page
3. Render sentinel after the grid when `hasMore`
4. Status: initial “Searching…” / “Loading…”; append “Loading more…”

### `UserAssetGrid`

Add an optional footer/sentinel slot (e.g. `footer?: ReactNode`) so My / Upload / AI can mount the sentinel without duplicating the grid markup.

### `LeftToolPanel` Upload / AI Images

- Replace one-shot `fetchUserAssets` with paginated load + append
- Same sentinel / observer pattern against panel `.content`
- After successful upload or AI generate, reset to page 1 and reload the first page

## Error handling

| Case | Behavior |
| --- | --- |
| First page fails | Empty list + error status; no sentinel |
| Load-more fails | Keep existing items; show error; `loadingMore = false`; next intersection retries |
| Tab / query change mid-flight | Ignore stale responses (request id / cancelled flag) |

## Testing

1. **`userAssetStore`**: `listUserAssets` calls `range` / uses `count: 'exact'`; respects `source`; returns `total` and paged `items`
2. **Unsplash search UI logic** (unit or source-level as existing panel tests do): page 2 appends; stops when `page >= totalPages`; query/tab change resets to page 1
3. **My / Upload / AI**: paginated append; `hasMore` false when `items.length >= total`
4. Existing upload / list tests updated for the new return shape

## Implementation notes

- Author: Mike
- Prefer extracting scroll helpers once; do not couple Images to FontFamilyPicker internals
- Do not change Unsplash download tracking or insert payload shape
- Keep masonry / grid CSS; only add sentinel + loading-more styles as needed
