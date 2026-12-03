# Canvas User Assets Upload / AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist canvas uploads and AI-generated images to `user_assets` / `user-assets`, distinguish them via `source`, and surface filtered libraries under Upload, AI Image, and Assets → My.

**Architecture:** Add `user_assets.source` (`upload` | `ai`). Client uploads go through Supabase RLS into Storage + rows; canvas AI generation goes through `POST /api/assets/generate` then `uploadUserAsset`. Compose continues to call `uploadUserAsset` with `source: 'ai'`. Shared list helpers + a small grid component power the three UI surfaces; success paths auto-insert `asset:` srcs onto the canvas.

**Tech Stack:** React 19, TypeScript, Vitest, Supabase JS (RLS + Storage), Nitro API routes, Vercel AI Gateway image models (`generateImageAsset`).

**Spec:** `docs/superpowers/specs/2026-07-21-canvas-user-assets-upload-ai-design.md`

## Global Constraints

- Bucket name stays `user-assets` (do not rename)
- `source` ∈ `upload` | `ai`; default `'ai'` for existing rows
- Keep `kind` ∈ `background` | `hero` | `other` (compose roles)
- Canvas insert src must be `asset:user-assets/...`, never permanent `data:` from upload/AI flows
- List scope = current user’s **all** assets (cross-project)
- Auto-insert on successful upload and AI generate
- Author name in new file headers: Mike

---

## File Structure

| File | Responsibility |
| --- | --- |
| `supabase/migrations/202607210005_user_assets_source.sql` | Add `source` column + index |
| `api/_lib/userAssets.ts` | Server upload helper; write `source` |
| `api/_lib/userAssets.test.ts` | Assert `source` on insert + rollback |
| `src/lib/generation/pageAssets.ts` | Pass `source: 'ai'` into upload |
| `src/lib/generation/pageAssets.test.ts` | Assert upload calls include `source: 'ai'` |
| `src/lib/userAssetStore.ts` | Client list / upload / signed URL helpers |
| `src/lib/userAssetStore.test.ts` | List filter + upload rollback tests |
| `src/lib/generateUserAsset.ts` | Client wrapper for `/api/assets/generate` |
| `src/lib/generateUserAsset.test.ts` | Request/response parsing tests |
| `server/api/assets/generate.post.ts` | Auth → generate → persist AI asset |
| `src/components/canvas/UserAssetGrid.tsx` | Reusable thumbnail grid |
| `src/components/canvas/UserAssetGrid.module.css` | Grid styles |
| `src/components/canvas/LeftToolPanel.tsx` | Upload + AI panels wired to store/API |
| `src/components/canvas/LeftToolPanel.module.css` | Prompt / status styles if needed |
| `src/components/canvas/UnsplashAssetSearch.tsx` | Real My tab list |
| `src/pages/CanvasPage.tsx` | Async upload handler; pass `projectId` |

---

### Task 1: Migration — `user_assets.source`

**Files:**
- Create: `supabase/migrations/202607210005_user_assets_source.sql`
- Modify: `supabase/README.md` (mention the new migration in the run order if listed)

**Interfaces:**
- Produces: column `public.user_assets.source text not null default 'ai'` with check `(source in ('upload', 'ai'))`; index `user_assets_user_id_source_created_at_idx`

- [ ] **Step 1: Add migration SQL**

```sql
-- Distinguish uploaded vs AI-generated user assets.
-- Author: Mike

alter table public.user_assets
  add column if not exists source text not null default 'ai';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_assets_source_check'
  ) then
    alter table public.user_assets
      add constraint user_assets_source_check
      check (source in ('upload', 'ai'));
  end if;
end $$;

create index if not exists user_assets_user_id_source_created_at_idx
  on public.user_assets (user_id, source, created_at desc);
```

- [ ] **Step 2: Document in README if migrations are listed**

Update `supabase/README.md` run order to include `202607210005_user_assets_source.sql` after `202607210004_...`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/202607210005_user_assets_source.sql supabase/README.md
git commit -m "$(cat <<'EOF'
feat: add user_assets.source for upload vs AI

EOF
)"
```

---

### Task 2: Server `uploadUserAsset` writes `source` + compose passes `ai`

**Files:**
- Modify: `api/_lib/userAssets.ts`
- Modify: `api/_lib/userAssets.test.ts`
- Modify: `src/lib/generation/pageAssets.ts`
- Modify: `src/lib/generation/pageAssets.test.ts`

**Interfaces:**
- Consumes: existing `uploadUserAsset`
- Produces:

```ts
export type UserAssetSource = 'upload' | 'ai';
export type UploadUserAssetInput = {
  bytes: Buffer;
  jobId?: string;
  kind: UserAssetKind;
  mediaType: string;
  projectId?: string;
  prompt?: string;
  source: UserAssetSource; // required
  userId: string;
};
```

- [ ] **Step 1: Extend unit tests**

In `api/_lib/userAssets.test.ts`, update the happy-path call to pass `source: 'ai'` and assert insert payload includes `source: 'ai'`. Add:

```ts
it('persists upload source when provided', async () => {
  const { uploadUserAsset } = await import('./userAssets');
  await uploadUserAsset({
    bytes: Buffer.from('png'),
    userId: 'user-1',
    kind: 'other',
    mediaType: 'image/png',
    source: 'upload',
  });
  expect(insert.mock.calls[0]?.[0]).toMatchObject({ source: 'upload', kind: 'other' });
});
```

Also update the rollback test call to include `source: 'ai'`.

In `src/lib/generation/pageAssets.test.ts`, after `generatePageAssets` runs, assert:

```ts
expect(uploadUserAsset).toHaveBeenCalledWith(
  expect.objectContaining({ source: 'ai', kind: 'background' }),
);
expect(uploadUserAsset).toHaveBeenCalledWith(
  expect.objectContaining({ source: 'ai', kind: 'hero' }),
);
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `npm test -- api/_lib/userAssets.test.ts src/lib/generation/pageAssets.test.ts`

Expected: FAIL until implementation updated.

- [ ] **Step 3: Implement**

In `api/_lib/userAssets.ts`, add `UserAssetSource`, require `source` on `UploadUserAssetInput`, and include `source: input.source` in the insert row.

In `pageAssets.ts` `persistGeneratedImage`, pass `source: 'ai'` into `uploadUserAsset(...)`.

- [ ] **Step 4: Run tests — expect PASS**

Run: `npm test -- api/_lib/userAssets.test.ts src/lib/generation/pageAssets.test.ts`

- [ ] **Step 5: Commit**

```bash
git add api/_lib/userAssets.ts api/_lib/userAssets.test.ts \
  src/lib/generation/pageAssets.ts src/lib/generation/pageAssets.test.ts
git commit -m "$(cat <<'EOF'
feat: persist user asset source on upload and compose

EOF
)"
```

---

### Task 3: Client `userAssetStore` — list + upload

**Files:**
- Create: `src/lib/userAssetStore.ts`
- Create: `src/lib/userAssetStore.test.ts`

**Interfaces:**
- Consumes: `supabase`, `USER_ASSETS_BUCKET`, `toAssetSrc`, `createSignedUrlMap`, `assetRefKey` from `src/lib/userAssets.ts`
- Produces:

```ts
export type UserAssetSource = 'upload' | 'ai';
export type UserAssetKind = 'background' | 'hero' | 'other';
export type UserAssetRecord = {
  id: string;
  userId: string;
  projectId: string | null;
  bucket: string;
  storagePath: string;
  mediaType: string;
  kind: UserAssetKind;
  source: UserAssetSource;
  prompt: string | null;
  byteSize: number | null;
  createdAt: string;
  src: string;
  displayUrl?: string;
};

export const USER_ASSET_MAX_BYTES = 20 * 1024 * 1024;
export const USER_ASSET_ACCEPT = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const;

export function validateUserAssetFile(file: File): string | null;
export async function listUserAssets(options?: {
  source?: UserAssetSource;
}): Promise<UserAssetRecord[]>;
export async function resolveUserAssetDisplayUrls(
  assets: UserAssetRecord[],
): Promise<UserAssetRecord[]>;
export async function uploadUserImage(
  file: File,
  options?: { projectId?: string },
): Promise<UserAssetRecord>;
```

- [ ] **Step 1: Write failing tests in `src/lib/userAssetStore.test.ts`**

Cover:
1. `validateUserAssetFile` — reject gif / oversized; accept png
2. `listUserAssets({ source: 'upload' })` — maps row to `asset:` src and calls `.eq('source', 'upload')`
3. `uploadUserImage` — storage upload + insert with `source: 'upload'`, `kind: 'other'`
4. `uploadUserImage` — insert failure triggers storage `remove`

Mock `./supabase` with fluent query chain matching the implementation (`select` → `eq` → optional second `eq` → `order`).

- [ ] **Step 2: Run test — expect FAIL**

Run: `npm test -- src/lib/userAssetStore.test.ts`

Expected: FAIL — module missing.

- [ ] **Step 3: Implement `src/lib/userAssetStore.ts`**

Behavior requirements:
- Throw if `supabase` is null or user missing
- Path: `{userId}/{assetId}.{ext}` using `crypto.randomUUID()`
- On insert failure after storage success: `remove([storagePath])` then throw
- `listUserAssets` orders by `created_at` descending
- `resolveUserAssetDisplayUrls` uses `createSignedUrlMap` + `assetRefKey`

- [ ] **Step 4: Run tests — expect PASS**

Run: `npm test -- src/lib/userAssetStore.test.ts`

- [ ] **Step 5: Commit**

```bash
git add src/lib/userAssetStore.ts src/lib/userAssetStore.test.ts
git commit -m "$(cat <<'EOF'
feat: add client user asset list and upload helpers

EOF
)"
```

---

### Task 4: AI generate API + client wrapper

**Files:**
- Create: `server/api/assets/generate.post.ts`
- Create: `src/lib/generateUserAsset.ts`
- Create: `src/lib/generateUserAsset.test.ts`

**Interfaces:**
- Consumes: `authenticateRequest`, `json` from `server/lib/http.ts`; `generateImageAsset`; `RASTER_IMAGE_MODEL`; `uploadUserAsset`; `parseAssetSrc`
- Produces:

```ts
// POST /api/assets/generate
// body: { prompt: string; projectId?: string }
// 200: { id, src, storagePath, mediaType, source: 'ai', kind: 'other', prompt }
// errors: { code, message }

export async function generateUserAsset(input: {
  prompt: string;
  projectId?: string;
}): Promise<{
  id: string;
  src: string;
  storagePath: string;
  mediaType: string;
  source: 'ai';
  kind: 'other';
  prompt: string;
}>;
```

- [ ] **Step 1: Write client tests (`src/lib/generateUserAsset.test.ts`)**

Mock `./apiAuth` `authHeaders`. Stub `fetch`:
1. Happy path posts JSON `{ prompt, projectId }` to `/api/assets/generate` and returns mapped payload
2. Non-OK response throws using `message`

- [ ] **Step 2: Run test — expect FAIL**

Run: `npm test -- src/lib/generateUserAsset.test.ts`

- [ ] **Step 3: Implement client + API**

`src/lib/generateUserAsset.ts`:
- Trim prompt; empty → throw
- `fetch('/api/assets/generate', { method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(...) })`
- Validate `id` + `src` present

`server/api/assets/generate.post.ts`:
- `authenticateRequest(event.req)`
- Read body; empty prompt → 400 `NO_INPUT`
- `generateImageAsset({ model: RASTER_IMAGE_MODEL, prompt })`; null → 500 `IMAGE_FAILED`
- `uploadUserAsset({ bytes, kind: 'other', mediaType, projectId, prompt, source: 'ai', userId: auth.user.id })`
- Return `{ id, src, storagePath, mediaType, source: 'ai', kind: 'other', prompt }`
- Keep `uploadUserAsset` return type as `string` (compose compatibility); derive `id` from storage path filename stem via `parseAssetSrc`

- [ ] **Step 4: Run tests — expect PASS**

Run: `npm test -- src/lib/generateUserAsset.test.ts api/_lib/userAssets.test.ts`

- [ ] **Step 5: Commit**

```bash
git add server/api/assets/generate.post.ts \
  src/lib/generateUserAsset.ts src/lib/generateUserAsset.test.ts
git commit -m "$(cat <<'EOF'
feat: add canvas AI image generate API

EOF
)"
```

---

### Task 5: Shared `UserAssetGrid` + wire Upload / AI / My UI

**Files:**
- Create: `src/components/canvas/UserAssetGrid.tsx`
- Create: `src/components/canvas/UserAssetGrid.module.css`
- Modify: `src/components/canvas/LeftToolPanel.tsx`
- Modify: `src/components/canvas/LeftToolPanel.module.css`
- Modify: `src/components/canvas/UnsplashAssetSearch.tsx`
- Modify: `src/pages/CanvasPage.tsx`

**Interfaces:**
- Consumes: `listUserAssets`, `resolveUserAssetDisplayUrls`, `uploadUserImage`, `UserAssetRecord`; `generateUserAsset`
- Produces:

```tsx
type UserAssetGridProps = {
  assets: UserAssetRecord[];
  emptyLabel: string;
  loading?: boolean;
  error?: string | null;
  onSelect: (asset: UserAssetRecord) => void;
};

// LeftToolPanel gains:
projectId: string;
onUploadImage: (file: File) => void | Promise<void>;
```

- [ ] **Step 1: Add `UserAssetGrid` component + CSS**

2-column thumbnail buttons; show `displayUrl` when present; loading / error / empty text states.

- [ ] **Step 2: Wire Upload + AI panels in `LeftToolPanel`**

Panel-local state for each list (`assets`, `loading`, `error`, busy flags).

Upload:
- Keep drop zone; on file chosen call `await onUploadImage(file)` then refresh `listUserAssets({ source: 'upload' })` + signed URLs
- Show `UserAssetGrid` under zone; `onSelect` → `onInsertImage({ alt, src: asset.src })`
- Load list when `activeTool === 'upload'`

AI Image:
- Replace placeholders with textarea + Generate button
- On generate: `generateUserAsset({ prompt, projectId })` → `onInsertImage({ alt: prompt, src })` → refresh `source: 'ai'` list
- Show errors inline; disable button while generating / empty prompt
- Load list when `activeTool === 'aiImage'`

Pass `projectId={project.id}` from `CanvasPage`.

- [ ] **Step 3: Change `CanvasPage.handleUploadImage` to persist**

```ts
const handleUploadImage = async (file: File) => {
  const record = await uploadUserImage(file, { projectId: project.id });
  insertImageFromPayload({ alt: file.name, src: record.src });
};
```

Remove FileReader `data:` path.

If newly inserted `asset:` images do not render until reload, reuse the existing canvas signed-url refresh path that already handles document asset refs (do not invent a second resolver).

- [ ] **Step 4: Wire Assets → My in `UnsplashAssetSearch`**

When `activeTab === 'my'`:
- `listUserAssets()` (no source filter) + `resolveUserAssetDisplayUrls`
- Render `UserAssetGrid`; click inserts via `onInsertImage`
- Remove coming-soon placeholders

- [ ] **Step 5: Manual smoke**

1. Upload PNG → slide insert + Upload list + My
2. AI generate → slide insert + AI list + My
3. Thumbnail click re-inserts in all three places
4. After migration, compose-generated rows appear under AI / My as `ai`

- [ ] **Step 6: Run related tests**

Run: `npm test -- api/_lib/userAssets.test.ts src/lib/userAssetStore.test.ts src/lib/generateUserAsset.test.ts src/lib/generation/pageAssets.test.ts`

- [ ] **Step 7: Commit**

```bash
git add src/components/canvas/UserAssetGrid.tsx \
  src/components/canvas/UserAssetGrid.module.css \
  src/components/canvas/LeftToolPanel.tsx \
  src/components/canvas/LeftToolPanel.module.css \
  src/components/canvas/UnsplashAssetSearch.tsx \
  src/pages/CanvasPage.tsx
git commit -m "$(cat <<'EOF'
feat: wire canvas upload, AI generate, and My asset lists

EOF
)"
```

---

## Spec Coverage Check

| Spec requirement | Task |
| --- | --- |
| `source` column + default `ai` | Task 1 |
| `uploadUserAsset` writes source; compose `ai` | Task 2 |
| Client upload + list + rollback | Task 3 |
| `POST /api/assets/generate` | Task 4 |
| Upload panel list + auto-insert | Task 5 |
| AI panel generate + list + auto-insert | Task 5 |
| Assets → My all sources | Task 5 |
| No `data:` persistence from upload | Task 5 |
| Thumbnail re-insert | Task 5 |

## Consistency Notes

- `UserAssetSource = 'upload' | 'ai'` on server and client
- Canvas upload/AI flows use `kind: 'other'`
- `uploadUserAsset` keeps `Promise<string>` return for compose compatibility
- No TBD / placeholder steps remain
