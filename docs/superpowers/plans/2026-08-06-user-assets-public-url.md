# User Assets Public URL Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make only the `user-assets` Supabase Storage bucket publicly readable and resolve its `asset:` references to stable public URLs without signed-URL expiry.

**Architecture:** Keep documents and database rows storing `asset:user-assets/...` references. A shared pure mapper accepts only `USER_ASSETS_BUCKET` refs and a Supabase `getPublicUrl` callback; browser and server wrappers supply their respective clients. `canvas-documents` remains private and keeps its existing signed preview URL flow.

**Tech Stack:** TypeScript 6, React 19, Supabase JS 2, Supabase Storage/RLS, Vitest 3

---

## File map

- Create: `supabase/migrations/202608060001_make_user_assets_public.sql` — flip only `user-assets` to public.
- Create: `tests/integration/userAssetsStorage.test.ts` — opt-in live Storage/RLS checks.
- Create: `src/lib/userAssetsPublicUrl.test.ts` — public URL mapper tests.
- Delete: `src/lib/userAssetsSignedUrlCache.test.ts` — obsolete signed URL cache tests.
- Modify: `src/lib/userAssetSrc.ts` — shared bucket-scoped public URL mapper.
- Modify: `src/lib/userAssets.ts` — browser wrapper; remove signing/cache/TTL code.
- Modify: `api/_lib/userAssets.ts` — server/admin wrapper.
- Modify: `api/_lib/userAssets.test.ts` — server public URL wrapper coverage.
- Modify: `src/pages/CanvasPage.tsx` — synchronous public URL map updates.
- Modify: `src/lib/userAssetStore.ts` and `src/lib/userAssetStore.test.ts` — public thumbnail URLs.
- Modify: `src/lib/imageInsertSize.ts` and `src/lib/imageInsertSize.test.ts` — probe public URLs.
- Modify: `src/lib/canvasExport.ts` — public URLs before rasterization.
- Modify: `src/components/canvas/UnsplashAssetSearch.tsx` — remove obsolete await.
- Modify: `src/components/canvas/LeftToolPanel.tsx` — remove obsolete await.
- Modify: `src/components/canvas/AiImagePanel.tsx` — remove obsolete await.
- Modify: `api/_lib/projectShare.ts` — public user-asset URL map; keep document download private.
- Modify: `api/_lib/plazaTemplates.ts` — public user-asset URL map; keep preview signing.
- Modify: `docs/superpowers/specs/2026-08-06-user-assets-public-url-design.md` — already reviewed and approved.

### Task 1: Add the bucket-scoped public URL mapper

**Files:**
- Modify: `src/lib/userAssetSrc.ts`
- Create: `src/lib/userAssetsPublicUrl.test.ts`
- Delete: `src/lib/userAssetsSignedUrlCache.test.ts`

- [ ] **Step 1: Write failing mapper tests**

Create `src/lib/userAssetsPublicUrl.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  USER_ASSETS_BUCKET,
  buildPublicUserAssetUrlMap,
} from './userAssetSrc';

describe('buildPublicUserAssetUrlMap', () => {
  it('maps user-assets refs to stable public URLs', () => {
    const resolve = vi.fn(
      (path: string) => `https://project.supabase.co/storage/v1/object/public/user-assets/${path}`,
    );

    expect(
      buildPublicUserAssetUrlMap(
        [
          { bucket: USER_ASSETS_BUCKET, storagePath: 'u1/a.png' },
          { bucket: USER_ASSETS_BUCKET, storagePath: 'u1/b.webp' },
        ],
        resolve,
      ),
    ).toEqual({
      'user-assets/u1/a.png':
        'https://project.supabase.co/storage/v1/object/public/user-assets/u1/a.png',
      'user-assets/u1/b.webp':
        'https://project.supabase.co/storage/v1/object/public/user-assets/u1/b.webp',
    });
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it('never converts refs from another bucket', () => {
    const resolve = vi.fn(() => 'https://example.test/should-not-be-used');

    expect(
      buildPublicUserAssetUrlMap(
        [{ bucket: 'canvas-documents', storagePath: 'u1/project.json' }],
        resolve,
      ),
    ).toEqual({});
    expect(resolve).not.toHaveBeenCalled();
  });

  it('skips empty paths and empty resolver results', () => {
    expect(
      buildPublicUserAssetUrlMap(
        [
          { bucket: USER_ASSETS_BUCKET, storagePath: '' },
          { bucket: USER_ASSETS_BUCKET, storagePath: 'u1/missing.png' },
        ],
        () => undefined,
      ),
    ).toEqual({});
  });
});
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
npm test -- src/lib/userAssetsPublicUrl.test.ts
```

Expected: FAIL because `buildPublicUserAssetUrlMap` is not exported.

- [ ] **Step 3: Implement the pure mapper**

Add to `src/lib/userAssetSrc.ts` and remove `ASSET_SIGNED_URL_TTL_SECONDS`:

```ts
export type PublicUserAssetUrlResolver = (
  storagePath: string,
) => string | undefined;

export function buildPublicUserAssetUrlMap(
  refs: AssetRef[],
  resolvePublicUrl: PublicUserAssetUrlResolver,
): Record<string, string> {
  const urlMap: Record<string, string> = {};

  for (const ref of refs) {
    if (ref.bucket !== USER_ASSETS_BUCKET || !ref.storagePath) {
      continue;
    }
    const publicUrl = resolvePublicUrl(ref.storagePath);
    if (publicUrl) {
      urlMap[assetRefKey(ref)] = publicUrl;
    }
  }

  return urlMap;
}
```

- [ ] **Step 4: Replace the browser signing implementation**

In `src/lib/userAssets.ts`:

1. Import `buildPublicUserAssetUrlMap`.
2. Stop importing/exporting `ASSET_SIGNED_URL_TTL_SECONDS`.
3. Delete `SIGNED_URL_REFRESH_MARGIN_MS`, `signedUrlCache`, `inFlightSignings`, `signBucketPaths`, and `createSignedUrlMap`.
4. Add:

```ts
export function createPublicUserAssetUrlMap(
  refs: AssetRef[],
): Record<string, string> {
  if (!supabase || refs.length === 0) {
    return {};
  }

  const bucket = supabase.storage.from(USER_ASSETS_BUCKET);
  return buildPublicUserAssetUrlMap(
    refs,
    (storagePath) => bucket.getPublicUrl(storagePath).data.publicUrl,
  );
}
```

- [ ] **Step 5: Delete obsolete cache tests and run helper tests**

Delete `src/lib/userAssetsSignedUrlCache.test.ts`.

Run:

```bash
npm test -- src/lib/userAssetsPublicUrl.test.ts src/lib/userAssets.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit the shared resolver**

```bash
git add src/lib/userAssetSrc.ts src/lib/userAssets.ts src/lib/userAssetsPublicUrl.test.ts src/lib/userAssetsSignedUrlCache.test.ts
git commit -m "refactor: resolve user assets with public URLs"
```

### Task 2: Add the server/admin public URL wrapper

**Files:**
- Modify: `api/_lib/userAssets.ts`
- Modify: `api/_lib/userAssets.test.ts`

- [ ] **Step 1: Extend the admin helper test mock**

Add a `getPublicUrl` mock beside the existing upload/remove mocks:

```ts
const getPublicUrl = vi.fn();

// Inside storage.from()
getPublicUrl: (...args: unknown[]) => getPublicUrl(...args),
```

Reset it in `beforeEach`, then add:

```ts
it('builds public URLs only for user-assets refs', async () => {
  getPublicUrl.mockImplementation((path: string) => ({
    data: {
      publicUrl: `https://project.supabase.co/storage/v1/object/public/user-assets/${path}`,
    },
  }));
  const { createAdminPublicUserAssetUrlMap } = await import('./userAssets');

  expect(
    createAdminPublicUserAssetUrlMap([
      { bucket: 'user-assets', storagePath: 'u1/a.png' },
      { bucket: 'canvas-documents', storagePath: 'u1/project.json' },
    ]),
  ).toEqual({
    'user-assets/u1/a.png':
      'https://project.supabase.co/storage/v1/object/public/user-assets/u1/a.png',
  });
  expect(getPublicUrl).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run:

```bash
npm test -- api/_lib/userAssets.test.ts
```

Expected: FAIL because `createAdminPublicUserAssetUrlMap` does not exist.

- [ ] **Step 3: Implement the admin wrapper**

In `api/_lib/userAssets.ts`, import `AssetRef` and `buildPublicUserAssetUrlMap`, then add:

```ts
export function createAdminPublicUserAssetUrlMap(
  refs: AssetRef[],
): Record<string, string> {
  if (refs.length === 0) {
    return {};
  }
  const bucket = getSupabaseAdmin().storage.from(USER_ASSETS_BUCKET);
  return buildPublicUserAssetUrlMap(
    refs,
    (storagePath) => bucket.getPublicUrl(storagePath).data.publicUrl,
  );
}
```

- [ ] **Step 4: Run the focused test**

Run:

```bash
npm test -- api/_lib/userAssets.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit the server wrapper**

```bash
git add api/_lib/userAssets.ts api/_lib/userAssets.test.ts
git commit -m "refactor: add server public user asset URLs"
```

### Task 3: Convert browser consumers without introducing a broken frame

**Files:**
- Modify: `src/pages/CanvasPage.tsx`
- Modify: `src/lib/userAssetStore.ts`
- Modify: `src/lib/userAssetStore.test.ts`
- Modify: `src/lib/imageInsertSize.ts`
- Modify: `src/lib/imageInsertSize.test.ts`
- Modify: `src/lib/canvasExport.ts`
- Modify: `src/components/canvas/UnsplashAssetSearch.tsx`
- Modify: `src/components/canvas/LeftToolPanel.tsx`
- Modify: `src/components/canvas/AiImagePanel.tsx`

- [ ] **Step 1: Update image probing tests to expect public URL resolution**

In `src/lib/imageInsertSize.test.ts`, rename the mock to `createPublicUserAssetUrlMap`, return a plain object synchronously, and update assertions/text:

```ts
const createPublicUserAssetUrlMap = vi.fn();

vi.mock('./userAssets', () => ({
  createPublicUserAssetUrlMap: (...args: unknown[]) =>
    createPublicUserAssetUrlMap(...args),
}));
```

The asset-ref case should return:

```ts
createPublicUserAssetUrlMap.mockReturnValue({
  'user-assets/u1/photo.png': 'https://public.example/photo.png',
});
```

Keep `resolveImageInsertSizeAsync` asynchronous because loading an image remains asynchronous.

- [ ] **Step 2: Update user asset store tests**

In `src/lib/userAssetStore.test.ts`, add `getPublicUrl` to the Storage mock:

```ts
const getPublicUrl = vi.fn((path: string) => ({
  data: { publicUrl: `https://public.example/${path}` },
}));
```

Add an assertion that `resolveUserAssetDisplayUrls(result.items)` returns:

```ts
expect(items[0]?.displayUrl).toBe(
  'https://public.example/user-1/asset-1.png',
);
```

- [ ] **Step 3: Run the two focused suites and verify failure**

Run:

```bash
npm test -- src/lib/imageInsertSize.test.ts src/lib/userAssetStore.test.ts
```

Expected: FAIL because consumers still import/call `createSignedUrlMap`.

- [ ] **Step 4: Convert library consumers**

Make these exact substitutions:

- `src/lib/imageInsertSize.ts`: call `createPublicUserAssetUrlMap([ref])` synchronously inside `resolveImageProbeSrc`; update “signed URL” comments to “browser-loadable public URL”.
- `src/lib/canvasExport.ts`: `resolveAssetsForRender` builds the public map synchronously; it may remain `async` if its callers already await it, but it must not perform signing.
- `src/lib/userAssetStore.ts`: make `resolveUserAssetDisplayUrls` synchronous and map `displayUrl` from `createPublicUserAssetUrlMap`.
- `UnsplashAssetSearch.tsx`, `LeftToolPanel.tsx`, `AiImagePanel.tsx`: remove only the now-obsolete `await resolveUserAssetDisplayUrls(...)`; preserve surrounding request/error handling.

- [ ] **Step 5: Convert `CanvasPage` and preserve immediate display**

Replace the signed helper import with `createPublicUserAssetUrlMap`.

Change the URL-map effect to synchronous resolution:

```ts
useEffect(() => {
  if (!assetRefsSignature) {
    setAssetUrlMap({});
    return;
  }
  setAssetUrlMap(
    createPublicUserAssetUrlMap(collectAssetRefs(documentRef.current)),
  );
}, [assetRefsSignature]);
```

For pasted uploads, merge the public URL into state before swapping the element from the object URL to its `asset:` ref:

```ts
const ref = { bucket: record.bucket, storagePath: record.storagePath };
const map = createPublicUserAssetUrlMap([ref]);
setAssetUrlMap((current) => ({ ...current, ...map }));
applyDocumentLive((current) =>
  setCanvasImageElementSrc(current, elementId, record.src),
);
```

For image replacement, remove `await`:

```ts
const map = createPublicUserAssetUrlMap([ref]);
setAssetUrlMap((current) => ({ ...current, ...map }));
preview = map[assetRefKey(ref)] ?? payload.src;
```

- [ ] **Step 6: Run browser-focused tests**

Run:

```bash
npm test -- src/lib/imageInsertSize.test.ts src/lib/userAssetStore.test.ts src/lib/userAssets.test.ts
```

Expected: PASS.

- [ ] **Step 7: Type-check the converted browser call sites**

Run:

```bash
npx tsc -b --pretty false
```

Expected: exit 0 and no remaining Promise/sync type errors.

- [ ] **Step 8: Commit browser consumers**

```bash
git add src/pages/CanvasPage.tsx src/lib/userAssetStore.ts src/lib/userAssetStore.test.ts src/lib/imageInsertSize.ts src/lib/imageInsertSize.test.ts src/lib/canvasExport.ts src/components/canvas/UnsplashAssetSearch.tsx src/components/canvas/LeftToolPanel.tsx src/components/canvas/AiImagePanel.tsx
git commit -m "refactor: use public URLs for canvas user assets"
```

### Task 4: Convert share and plaza payloads while keeping previews private

**Files:**
- Modify: `api/_lib/projectShare.ts`
- Modify: `api/_lib/plazaTemplates.ts`
- Modify: `api/_lib/projectShare.test.ts`
- Modify: `api/_lib/plazaTemplates.test.ts`

- [ ] **Step 1: Add payload helper tests**

In `api/_lib/projectShare.test.ts`, add a hoisted mock and import the new helper:

```ts
const createAdminPublicUserAssetUrlMap = vi.fn();

vi.mock('./userAssets', () => ({
  createAdminPublicUserAssetUrlMap: (...args: unknown[]) =>
    createAdminPublicUserAssetUrlMap(...args),
}));
```

Add this test using the same minimal document shape already used by the collection test:

```ts
it('creates the share asset map through the bucket-scoped public resolver', () => {
  const expected = {
    'user-assets/u1/photo.png': 'https://public.example/u1/photo.png',
  };
  createAdminPublicUserAssetUrlMap.mockReturnValue(expected);

  expect(
    createShareAssetUrlMap({
      activeSlideId: 's1',
      selectedElementIds: [],
      slides: [
        {
          id: 's1',
          name: 'One',
          elements: [
            { id: 'e1', type: 'image', src: 'asset:user-assets/u1/photo.png' },
          ],
        },
      ],
    } as never),
  ).toEqual(expected);
  expect(createAdminPublicUserAssetUrlMap).toHaveBeenCalledWith([
    { bucket: 'user-assets', storagePath: 'u1/photo.png' },
  ]);
});
```

Add the equivalent mock to `api/_lib/plazaTemplates.test.ts` and this test:

```ts
it('creates the plaza asset map through the bucket-scoped public resolver', () => {
  const expected = {
    'user-assets/u1/photo.png': 'https://public.example/u1/photo.png',
  };
  createAdminPublicUserAssetUrlMap.mockReturnValue(expected);

  expect(
    createPlazaAssetUrlMap({
      activeSlideId: 's1',
      selectedElementIds: [],
      slides: [
        {
          id: 's1',
          name: 'One',
          elements: [
            { id: 'e1', type: 'image', src: 'asset:user-assets/u1/photo.png' },
          ],
        },
      ],
    } as never),
  ).toEqual(expected);
});
```

Do not change tests or code for `CANVAS_DOCUMENTS_BUCKET` preview signing.

- [ ] **Step 2: Run API tests and verify failure**

Run:

```bash
npm test -- api/_lib/projectShare.test.ts api/_lib/plazaTemplates.test.ts
```

Expected: FAIL until the wrappers replace signed URL batching.

- [ ] **Step 3: Replace project-share user asset signing**

In `api/_lib/projectShare.ts`:

- Remove `ASSET_SIGNED_URL_TTL_SECONDS`, `AssetRef`, and `assetRefKey` imports if no longer used.
- Import `createAdminPublicUserAssetUrlMap`.
- Replace the `groupRefsByBucket(...).createSignedUrls(...)` loop with:

```ts
const assetUrlMap = createAdminPublicUserAssetUrlMap(refs);
```

- Delete `groupRefsByBucket` when it has no callers.
- Keep `admin.storage.from(CANVAS_DOCUMENTS_BUCKET).download(...)` unchanged.

- [ ] **Step 4: Replace plaza document asset signing**

In `api/_lib/plazaTemplates.ts`:

- Replace `signDocumentAssetUrlMap` with synchronous `createPlazaAssetUrlMap`.
- Use `createAdminPublicUserAssetUrlMap(collectDocumentAssetRefs(document))`.
- Keep `PREVIEW_SIGNED_URL_TTL_SEC` and the `canvas-documents` preview `createSignedUrls` block unchanged.
- Remove only the user-asset `ASSET_SIGNED_URL_TTL_SECONDS` import.

- [ ] **Step 5: Run API tests**

Run:

```bash
npm test -- api/_lib/projectShare.test.ts api/_lib/plazaTemplates.test.ts api/_lib/userAssets.test.ts
```

Expected: PASS, with preview signing tests still passing.

- [ ] **Step 6: Commit API consumers**

```bash
git add api/_lib/projectShare.ts api/_lib/projectShare.test.ts api/_lib/plazaTemplates.ts api/_lib/plazaTemplates.test.ts
git commit -m "refactor: publish user asset URLs in shared payloads"
```

### Task 5: Make the bucket public and verify anti-enumeration

**Files:**
- Create: `supabase/migrations/202608060001_make_user_assets_public.sql`
- Create: `tests/integration/userAssetsStorage.test.ts`

- [ ] **Step 1: Write an opt-in Storage integration test**

Create `tests/integration/userAssetsStorage.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const runIntegration =
  process.env.RUN_SUPABASE_STORAGE_INTEGRATION === '1';

describe.runIf(runIntegration)('user-assets Storage access', () => {
  const bucket = 'user-assets';
  const password = `Test-${randomUUID()}!aA1`;
  let admin: SupabaseClient | null = null;
  let anonymous!: SupabaseClient;
  let userAClient!: SupabaseClient;
  let userBClient!: SupabaseClient;
  let userA: User | null = null;
  let userB: User | null = null;
  let pathA = '';
  let pathB = '';

  beforeAll(async () => {
    if (process.env.SUPABASE_STORAGE_TEST_PROJECT !== '1') {
      throw new Error(
        'Set SUPABASE_STORAGE_TEST_PROJECT=1 only for a disposable test project.',
      );
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !publishableKey || !serviceRoleKey) {
      throw new Error('Supabase Storage integration environment is incomplete.');
    }

    const clientOptions = {
      auth: { autoRefreshToken: false, persistSession: false },
    };
    const adminClient = createClient(url, serviceRoleKey, clientOptions);
    admin = adminClient;
    anonymous = createClient(url, publishableKey, clientOptions);

    const createUser = async (label: string) => {
      const email = `storage-${label}-${randomUUID()}@example.test`;
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) {
        throw error ?? new Error(`Failed to create ${label}`);
      }
      const client = createClient(url, publishableKey, clientOptions);
      const signIn = await client.auth.signInWithPassword({ email, password });
      if (signIn.error) {
        throw signIn.error;
      }
      return { client, user: data.user };
    };

    ({ client: userAClient, user: userA } = await createUser('a'));
    ({ client: userBClient, user: userB } = await createUser('b'));
    if (!userA || !userB) {
      throw new Error('Storage integration users were not created.');
    }
    pathA = `${userA.id}/${randomUUID()}.png`;
    pathB = `${userB.id}/${randomUUID()}.png`;

    for (const [client, path] of [
      [userAClient, pathA],
      [userBClient, pathB],
    ] as const) {
      const { error } = await client.storage
        .from(bucket)
        .upload(path, new Uint8Array([137, 80, 78, 71]), {
          contentType: 'image/png',
          upsert: false,
        });
      if (error) {
        throw error;
      }
    }
  });

  afterAll(async () => {
    if (admin) {
      if (pathA || pathB) {
        await admin.storage.from(bucket).remove([pathA, pathB].filter(Boolean));
      }
      if (userA) {
        await admin.auth.admin.deleteUser(userA.id);
      }
      if (userB) {
        await admin.auth.admin.deleteUser(userB.id);
      }
    }
  });

  it('does not let anonymous clients enumerate objects', async () => {
    const { data, error } = await anonymous.storage.from(bucket).list('', {
      limit: 100,
    });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('lets a user list only their own folder', async () => {
    const own = await userAClient.storage.from(bucket).list(userA.id);
    expect(own.error).toBeNull();
    expect(own.data?.map((item) => item.name)).toContain(pathA.split('/')[1]);

    const other = await userAClient.storage.from(bucket).list(userB.id);
    expect(other.error).toBeNull();
    expect(other.data).toEqual([]);
  });

  it('lets an anonymous client download a known exact path', async () => {
    const { data } = anonymous.storage.from(bucket).getPublicUrl(pathA);
    const response = await fetch(data.publicUrl);
    expect(response.ok).toBe(true);
  });
});
```

The random users and paths avoid collisions. The explicit
`SUPABASE_STORAGE_TEST_PROJECT=1` guard prevents accidental production writes.

- [ ] **Step 2: Run the integration test before migration**

Against a disposable project with all existing migrations applied:

```bash
RUN_SUPABASE_STORAGE_INTEGRATION=1 \
SUPABASE_STORAGE_TEST_PROJECT=1 \
npm test -- tests/integration/userAssetsStorage.test.ts
```

Expected: the anonymous exact-path download assertion FAILS while `user-assets` is private.

- [ ] **Step 3: Add the idempotent bucket migration**

Create `supabase/migrations/202608060001_make_user_assets_public.sql`:

```sql
-- Serve unguessable user asset paths without expiring signed URLs.
-- Upload/update/delete/list permissions remain governed by storage.objects RLS.
-- Author: Mike

do $$
begin
  update storage.buckets
  set public = true
  where id = 'user-assets';

  if not found then
    raise exception 'Storage bucket user-assets does not exist';
  end if;
end
$$;
```

Apply all pending migrations to the disposable project:

```bash
npx supabase@latest db push \
  --db-url "$SUPABASE_STORAGE_TEST_DATABASE_URL"
```

Expected: the `202608060001_make_user_assets_public.sql` migration is applied successfully.

- [ ] **Step 4: Run the Storage integration test after migration**

Run:

```bash
RUN_SUPABASE_STORAGE_INTEGRATION=1 \
SUPABASE_STORAGE_TEST_PROJECT=1 \
npm test -- tests/integration/userAssetsStorage.test.ts
```

Expected: PASS for all four access rules. This verifies that public download does not accidentally grant object listing.

- [ ] **Step 5: Verify the default test run safely skips live integration**

Run:

```bash
npm test -- tests/integration/userAssetsStorage.test.ts
```

Expected: suite is skipped; no external project is contacted.

- [ ] **Step 6: Commit migration and integration coverage**

```bash
git add supabase/migrations/202608060001_make_user_assets_public.sql tests/integration/userAssetsStorage.test.ts
git commit -m "feat: make user asset objects publicly readable"
```

### Task 6: Remove legacy references and perform final verification

**Files:**
- Modify only files identified by the checks below if stale names/comments remain.

- [ ] **Step 1: Confirm user-asset signing code is gone**

Run:

```bash
rg -n "createSignedUrlMap|ASSET_SIGNED_URL_TTL_SECONDS|signedUrlCache|inFlightSignings" src api
```

Expected: no matches.

- [ ] **Step 2: Confirm private preview signing remains**

Run:

```bash
rg -n "PREVIEW_SIGNED_URL_TTL_SEC|createSignedUrls" src/lib/projectStore.ts api/_lib/plazaTemplates.ts
```

Expected: matches only for `canvas-documents` project preview URLs.

- [ ] **Step 3: Run all tests**

Run:

```bash
npm test
```

Expected: PASS; live Storage integration suite is skipped unless explicitly enabled.

- [ ] **Step 4: Run production build**

Run:

```bash
npm run build
```

Expected: TypeScript, Vite build, and prerender all exit 0.

- [ ] **Step 5: Perform manual acceptance**

1. Upload an image while signed in; confirm the displayed URL contains `/object/public/user-assets/` and no `token=`.
2. Refresh the canvas and confirm the image remains visible.
3. Open the exact public URL in a logged-out/private window; confirm it loads.
4. Confirm project-list preview URLs under `canvas-documents` remain signed.
5. Confirm share and plaza pages render user images.
6. Delete an asset, wait up to one minute for CDN invalidation, then confirm its public URL returns 404.


