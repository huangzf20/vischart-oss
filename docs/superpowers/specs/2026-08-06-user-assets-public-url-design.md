# User Assets Public URL Design

**Date:** 2026-08-06  
**Author:** Mike  
**Status:** Approved  

## Goal

Stop signing `user-assets` reads. Make the bucket publicly readable via stable, unguessable paths (capability URLs). Document refs stay `asset:…`; display resolves to Supabase public object URLs with no `token=` query.

Accepted trade-off: anyone who obtains a URL can read the object until the file is deleted and CDN invalidation propagates. App UI still only surfaces assets to signed-in owners (and share/plaza surfaces that intentionally publish them).

## Non-goals

- Longer filenames or removing the `{userId}/` prefix (UUID paths already resist enumeration)
- Making `canvas-documents` (JSON / project preview JPEGs) public
- Renaming or relocating existing objects
- Revoking access by turning off share without deleting storage objects

## Decisions

| Topic | Choice |
|-------|--------|
| Access model | Public bucket + unguessable path (capability URL) |
| Migration | Flip entire `user-assets` bucket to `public = true`; keep existing paths |
| Path format | Unchanged: `{userId}/{uuid}.{ext}` |
| Document refs | Unchanged: `asset:user-assets/{path}` |
| Metadata / listing | `user_assets` RLS unchanged — owners only |
| Upload / delete | Still auth + own-folder Storage policies |
| `canvas-documents` | Stay private; keep signed preview URLs |
| Signed URL cache / TTL | Remove for user-assets read path |
| Resolver scope | Generate public URLs only when `ref.bucket === USER_ASSETS_BUCKET`; never convert arbitrary/private bucket refs |

## Architecture

```
文档 asset:user-assets/{userId}/{uuid}.png
        → parseAssetSrc
        → verify bucket === USER_ASSETS_BUCKET
        → getPublicUrl(USER_ASSETS_BUCKET, path)   // sync, no network
        → https://…/object/public/user-assets/...
        → <img> / export / share / plaza
```

Write path unchanged: login → upload to `{userId}/{uuid}.ext` → insert `user_assets` → store `asset:` ref in the canvas document.

## Change surface

| Area | Change |
|------|--------|
| Migration | `storage.buckets` set `public = true` for `user-assets`. Keep owner insert/update/delete policies. Public GET does not rely on select RLS. Ensure anonymous/authenticated listing cannot enumerate others' objects. |
| `userAssetSrc` / `userAssets` | Add `publicUrlForUserAssetRef` / `createPublicUserAssetUrlMap` (or equivalent), explicitly rejecting refs outside `USER_ASSETS_BUCKET`. Retire `createSignedUrlMap` signing cache and `ASSET_SIGNED_URL_TTL_SECONDS` for this bucket's display path. |
| `CanvasPage`, `userAssetStore`, `canvasExport`, `imageInsertSize` | Resolve display URLs via public map; drop await-on-sign where resolution becomes sync. |
| `projectShare`, `plazaTemplates` | User asset images → `getPublicUrl`. Project preview images under `canvas-documents` remain signed. |
| Tests | Replace signed-URL cache tests with public URL resolution tests; assert share/plaza/store paths do not call `createSignedUrls` for `user-assets`. |

## Error handling

- Invalid `asset:` ref → omit from map / pass through unchanged for non-asset URLs
- Asset ref for a bucket other than `USER_ASSETS_BUCKET` → do not generate a public URL
- Missing object → browser 404 (same broken-image UX as today)
- Upload failure → roll back storage object and DB row (existing behavior)

## Security notes

Capability URLs are a common pattern (unlisted public objects). UUID v4 paths are not practically enumerable.

Hardening that still matters:

1. No public/anonymous Storage **list** of `user-assets`
2. No app API that dumps global asset catalogs
3. Accept URL leakage (share HTML, Referer, logs) as permanent read until delete
4. XSS can steal URLs shown in the page — same class of risk as today once a signed URL is in the DOM

Supabase public buckets bypass RLS only for object downloads. Listing still requires `SELECT` on `storage.objects`; the existing policy limits authenticated users to the folder whose first segment equals their user ID, and grants anonymous users no rows.

## Testing

### Unit

- `publicUrlForUserAssetRef` / `createPublicUserAssetUrlMap` produce stable public URLs for valid `user-assets` refs
- Refs for any other bucket are rejected/skipped rather than converted to public URLs
- Invalid refs are skipped
- Call sites for user assets do not invoke `createSignedUrls`
- Signed-URL cache tests removed or rewritten

### Storage integration

- Anonymous client cannot list `user-assets`
- Authenticated user A can list their own folder
- Authenticated user A cannot list user B's folder
- Anonymous client that knows an exact object path can download it

### Manual acceptance

1. Signed-in upload shows on canvas immediately; URL has no signature query
2. Reload after >1 hour — image still loads (no expiry blink)
3. Opening the public URL while logged out still works (by design)
4. Logged-out list of assets / Storage list cannot enumerate other users' files
5. Share page and plaza user-asset images work; project thumbnails (`canvas-documents`) unchanged
6. After deleting an asset and allowing CDN invalidation to propagate (normally within about one minute), its public URL returns 404

## Rollout

1. Ship migration flipping bucket public
2. Deploy code that resolves public URLs (old signed-URL code can be removed in the same change)
3. No backfill: existing paths become public as soon as the bucket flag flips
