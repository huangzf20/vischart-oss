# Canvas User Assets: Upload, AI Generate, and My Library

**Date:** 2026-07-21  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Canvas already has Upload and AI Image tool panels, plus an Assets → My tab, but:

- Upload inserts a local `data:` URL and never persists to Storage / `user_assets`
- AI Image inserts placeholder cards, with no real generation
- Assets → My is a “coming soon” stub
- Compose already uploads generated bitmaps via `uploadUserAsset`, but `user_assets` cannot distinguish **upload** vs **AI**

Users need a single asset library: upload and AI-generate on canvas, reuse from My / filtered lists, and treat compose-generated images as AI assets.

## Goals

1. Persist canvas uploads to `user-assets` Storage + `user_assets` rows (`source = upload`)
2. Real AI image generation on the canvas AI Image panel; persist as `source = ai`
3. Mark compose-generated images as `source = ai` (existing + new)
4. Assets → My lists **all** of the current user’s assets (upload + ai), cross-project
5. Upload panel shows upload-only list under the drop zone; AI panel shows ai-only list under the generator
6. Successful upload / AI generate **auto-inserts** into the current slide; list thumbnails remain clickable to insert again
7. Canvas image `src` continues to use `asset:user-assets/{path}` + signed URLs for display

## Non-Goals

- Renaming the Storage bucket (`user-assets` stays; “userassets” in the request means this bucket)
- Changing Unsplash Photos / Illustrations behavior
- Asset delete / rename / folders UI
- Billing / quota for AI generation
- Changing compose layout / slot protocol beyond tagging persisted images with `source = ai`
- Public CDN URLs (assets remain private + signed)

## Decision (locked)

**Approach:** Client upload + server AI generate (Approach 1)

| Topic | Choice |
| --- | --- |
| Origin field | New `user_assets.source` ∈ `upload` \| `ai` (keep `kind` for compose roles) |
| Default source | `'ai'` so existing compose rows classify correctly after migration |
| Bucket | Existing private `user-assets` |
| List scope | Current user’s **all** assets (cross-project) |
| Upload path | Browser → Supabase Storage + `user_assets` insert (RLS) |
| AI path | `POST /api/assets/generate` → `generateImageAsset` → `uploadUserAsset` |
| Canvas insert on success | Auto-insert for both upload and AI generate |
| List click | Insert again via existing `insertImageFromPayload` |
| Compose | Explicit `source: 'ai'` on `uploadUserAsset` |

## Data Model

New migration (additive):

```sql
alter table public.user_assets
  add column if not exists source text not null default 'ai'
  check (source in ('upload', 'ai'));

create index if not exists user_assets_user_id_source_created_at_idx
  on public.user_assets (user_id, source, created_at desc);
```

| Column | Role |
| --- | --- |
| `kind` | Compose semantics: `background` \| `hero` \| `other` |
| `source` | Origin: `upload` \| `ai` |

Assignment rules:

| Action | `source` | `kind` |
| --- | --- | --- |
| Canvas file upload | `upload` | `other` |
| Canvas AI generate | `ai` | `other` |
| Compose background / hero | `ai` | `background` / `hero` |

Path layout unchanged: `{userId}/{assetId}.{ext}`.

## Architecture

```
┌─────────────────┐     list/filter      ┌──────────────┐
│ LeftToolPanel   │ ───────────────────► │ user_assets  │
│ Upload / AI / My│                      │  (RLS)       │
└────────┬────────┘                      └──────▲───────┘
         │ upload file                           │
         ▼                                       │
┌─────────────────┐     storage object    ┌──────┴───────┐
│ userAssetStore  │ ───────────────────► │ user-assets  │
│ (client)        │     + row insert     │  (Storage)   │
└────────┬────────┘                      └──────────────┘
         │ AI generate
         ▼
┌─────────────────┐     generate+persist ┌──────────────┐
│ /api/assets/    │ ───────────────────► │ uploadUserAsset │
│ generate        │                      │ (admin, source=ai)│
└─────────────────┘                      └──────────────┘

Compose pageAssets ──► uploadUserAsset(source='ai', kind=background|hero)
```

### Client: `src/lib/userAssetStore.ts`

- `listUserAssets({ source?: 'upload' | 'ai' })` — current user, `created_at desc`
- `uploadUserImage(file, { projectId? })` — upload bytes, insert row (`source: upload`, `kind: other`), return asset record; on insert failure remove storage object
- Signed URLs via existing `createSignedUrlMap` / `toAssetSrc`

### Server: extend `api/_lib/userAssets.ts`

- `UploadUserAssetInput` gains `source: 'upload' | 'ai'`
- Compose callers pass `source: 'ai'`
- Insert includes `source`

### API: `server/api/assets/generate.post.ts`

- Auth required (`authenticateRequest`)
- Body: `{ prompt: string, projectId?: string }`
- Uses raster model (`RASTER_IMAGE_MODEL`) via `generateImageAsset`
- Persists with `uploadUserAsset({ source: 'ai', kind: 'other', prompt, ... })`
- Returns asset metadata including `asset:` `src`

### UI wiring (`LeftToolPanel` + `CanvasPage` + `UnsplashAssetSearch`)

| Surface | Content |
| --- | --- |
| Upload tool | Existing drop zone → `uploadUserImage` → auto-insert `asset:` src; grid of `source=upload` below |
| AI Image tool | Prompt + Generate → API → auto-insert; grid of `source=ai` below; remove placeholder cards |
| Assets → My | Real grid of all sources; remove “coming soon” placeholders |

`CanvasPage.handleUploadImage` stops using FileReader `data:` URLs for persistence.

## Error Handling

- No session / no Supabase client: disable upload & generate with clear message; do not fall back to `data:` URLs
- Upload: storage OK + DB fail → delete object; show error; no canvas insert
- AI: generation / timeout / persist fail → panel error; no insert / no orphan row when possible
- List load fail: empty + error text; canvas editing unaffected
- MIME / size: enforce bucket allowlist (`png/jpeg/webp/svg`) and 20MB client-side before upload
- Signed URL expiry: refresh map on list reload; document display continues existing canvas signing path

## Testing

- Migration / constraint / default `source = ai`
- `uploadUserAsset` writes `source`
- `userAssetStore`: list filter by source; upload rollback on insert failure
- Generate API: auth gate; success row is `ai` + `other`; failure leaves no asset
- UI (light): My shows both sources; Upload/AI panels filter; success path calls insert

## Acceptance Criteria

1. Uploading on canvas stores Storage object + `user_assets` row with `source = upload`, and inserts the image on the slide
2. AI generate on canvas stores row with `source = ai`, auto-inserts, and appears under the AI list
3. Compose-generated images appear in AI / My lists as `source = ai`
4. Assets → My shows all of the user’s upload + ai assets (cross-project)
5. Upload panel list is upload-only; AI panel list is ai-only
6. Clicking a thumbnail in any of the three lists inserts that asset onto the canvas
7. No new permanent `data:` image sources from the upload flow

## Implementation Scope (expected files)

| Area | Files |
| --- | --- |
| Migration | `supabase/migrations/20260721*_user_assets_source.sql` |
| Server asset helper | `api/_lib/userAssets.ts` (+ tests) |
| Compose persist | `src/lib/generation/pageAssets.ts` (+ tests if needed) |
| Client store | `src/lib/userAssetStore.ts` (+ tests) |
| Generate API | `server/api/assets/generate.post.ts` |
| Canvas UI | `LeftToolPanel.tsx`, `UnsplashAssetSearch.tsx`, `CanvasPage.tsx`, related CSS |

## Out of Scope Follow-ups

- Delete / manage assets from the panels
- Vector / style options on the canvas AI generator
- Project-scoped filtering toggle
- Deduplicating identical uploads
