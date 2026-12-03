# Canvas Share Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let canvas owners create a public read-only share link (with expiry) and toggle a template-plaza flag from the Share dialog.

**Architecture:** Share state lives on `projects` (`share_token`, `share_expires_at`, `shared_to_plaza`, `shared_to_plaza_at`). Owner APIs mutate those fields under auth. Public `GET /api/share/:token` validates the token, loads the live canvas JSON via service role, signs private `asset:` URLs, and returns a render payload. Frontend adds `/s/:token` (unauthenticated) with a read-only artboard + page pager, and wires the canvas Share button to a DownloadDialog-style popover.

**Tech Stack:** TypeScript, Nitro (`server/api`), Supabase admin client, React, Vitest, Node `crypto` for tokens.

**Spec:** `docs/superpowers/specs/2026-08-03-canvas-share-design.md`

**Two constraints that shape the code below:**

1. Server share code must import only from `src/lib/userAssetSrc.ts`. `src/lib/userAssets.ts` imports `src/lib/supabase.ts`, which reads the Vite-injected `__SUPABASE_URL__` / `__SUPABASE_PUBLISHABLE_KEY__` globals and constructs a browser client with `persistSession: true`. Those globals do not exist in the Nitro build. Existing server code (`api/_lib/userAssets.ts`) already follows this rule.
2. A share link is only usable when the project has a `document_path`. The share endpoint rejects unsaved projects rather than returning a URL that would 404 for the recipient.

---

## File Structure

**Create:**
- `supabase/migrations/202608030002_add_project_share_fields.sql` — share/plaza columns + unique index on token
- `api/_lib/projectShare.ts` — token, expiry presets, status mapping, DB helpers (owner + public)
- `api/_lib/projectShare.test.ts`
- `server/api/projects/[id]/share.get.ts`
- `server/api/projects/[id]/share.post.ts`
- `server/api/projects/[id]/share.delete.ts`
- `server/api/projects/[id]/plaza.post.ts`
- `server/api/share/[token].get.ts`
- `src/lib/projectShareClient.ts` — authenticated + public fetch helpers
- `src/lib/projectShareClient.test.ts`
- `src/components/canvas/ShareDialog.tsx`
- `src/components/canvas/ShareDialog.module.css`
- `src/lib/sharedCanvasPager.ts` — pure pager helpers
- `src/lib/sharedCanvasPager.test.ts`
- `src/pages/SharedCanvasPage.tsx`
- `src/pages/SharedCanvasPage.module.css`

**Modify:**
- `src/lib/appRoutes.ts` — `SHARE_ROUTE_PREFIX`, `isShareRoute`, `getShareTokenFromPath`
- `src/lib/appRoutes.test.ts` — `/s/...` is public; canvas stays protected
- `src/App.tsx` — render `SharedCanvasPage` without requiring a session
- `src/pages/CanvasPage.tsx` — open Share dialog, pass the existing `flushSave` so the document is persisted before a link is minted

**Do not change:** `PROJECT_SELECT` / `listProjects` (no `share_token` in list queries).

**Do not add** `@testing-library/react`. It is not a dependency; page behavior is covered through pure helpers plus manual QA.

---

### Task 1: Share helpers (token + expiry)

**Files:**
- Create: `api/_lib/projectShare.ts`
- Test: `api/_lib/projectShare.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// api/_lib/projectShare.test.ts
import { describe, expect, it } from 'vitest';
import {
  createShareToken,
  expiresAtFromPreset,
  matchExpiresInPreset,
  parseExpiresIn,
  type ShareExpiresIn,
} from './projectShare';

describe('projectShare helpers', () => {
  it('createShareToken returns a URL-safe token of at least 21 chars', () => {
    const token = createShareToken();
    expect(token.length).toBeGreaterThanOrEqual(21);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(createShareToken()).not.toBe(token);
  });

  it('parseExpiresIn accepts presets and rejects junk', () => {
    expect(parseExpiresIn('7d')).toBe('7d');
    expect(parseExpiresIn('forever')).toBe('forever');
    expect(parseExpiresIn('2d')).toBeNull();
    expect(parseExpiresIn(null)).toBeNull();
  });

  it('expiresAtFromPreset maps forever to null and days to ISO', () => {
    const now = new Date('2026-08-03T12:00:00.000Z');
    expect(expiresAtFromPreset('forever', now)).toBeNull();
    expect(expiresAtFromPreset('1d', now)).toBe('2026-08-04T12:00:00.000Z');
    expect(expiresAtFromPreset('7d', now)).toBe('2026-08-10T12:00:00.000Z');
    expect(expiresAtFromPreset('30d', now)).toBe('2026-09-02T12:00:00.000Z');
  });

  it('matchExpiresInPreset recovers nearest preset', () => {
    const now = new Date('2026-08-03T12:00:00.000Z');
    expect(matchExpiresInPreset(null, now)).toBe('forever');
    expect(matchExpiresInPreset(expiresAtFromPreset('7d', now), now)).toBe('7d');
    expect(matchExpiresInPreset('2020-01-01T00:00:00.000Z', now)).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run api/_lib/projectShare.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write minimal implementation**

```ts
// api/_lib/projectShare.ts
import { randomBytes } from 'node:crypto';
import type { CanvasDocument } from '../../src/lib/canvasModel';
import { normalizeCanvasDocument } from '../../src/lib/canvasModel';
// Import from userAssetSrc (pure), never from userAssets (pulls in the browser client).
import {
  ASSET_SIGNED_URL_TTL_SECONDS,
  assetRefKey,
  parseAssetSrc,
  type AssetRef,
} from '../../src/lib/userAssetSrc';
import { CANVAS_DOCUMENTS_BUCKET, getSupabaseAdmin } from './supabaseAdmin';

export type ShareExpiresIn = '1d' | '7d' | '30d' | 'forever';

const EXPIRES_IN_VALUES = new Set<ShareExpiresIn>(['1d', '7d', '30d', 'forever']);
const DAY_MS = 24 * 60 * 60 * 1000;
const PRESET_DAYS: Record<Exclude<ShareExpiresIn, 'forever'>, number> = {
  '1d': 1,
  '7d': 7,
  '30d': 30,
};

export function createShareToken(): string {
  return randomBytes(16).toString('base64url'); // 22 chars
}

export function parseExpiresIn(value: unknown): ShareExpiresIn | null {
  return typeof value === 'string' && EXPIRES_IN_VALUES.has(value as ShareExpiresIn)
    ? (value as ShareExpiresIn)
    : null;
}

export function expiresAtFromPreset(
  expiresIn: ShareExpiresIn,
  now: Date = new Date(),
): string | null {
  if (expiresIn === 'forever') {
    return null;
  }
  return new Date(now.getTime() + PRESET_DAYS[expiresIn] * DAY_MS).toISOString();
}

/** Best-effort UI preset; null when expiry is in the past or unmatched. */
export function matchExpiresInPreset(
  expiresAt: string | null,
  now: Date = new Date(),
): ShareExpiresIn | null {
  if (!expiresAt) {
    return 'forever';
  }
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  const days = ms / DAY_MS;
  let best: ShareExpiresIn | null = null;
  let bestDelta = Infinity;
  for (const [key, presetDays] of Object.entries(PRESET_DAYS) as Array<
    [Exclude<ShareExpiresIn, 'forever'>, number]
  >) {
    const delta = Math.abs(days - presetDays);
    if (delta < bestDelta && delta <= 0.51) {
      best = key;
      bestDelta = delta;
    }
  }
  return best;
}

export type ProjectShareStatus = {
  enabled: boolean;
  token: string | null;
  url: string | null;
  expiresAt: string | null;
  expiresIn: ShareExpiresIn | null;
  sharedToPlaza: boolean;
  sharedToPlazaAt: string | null;
};

export function buildShareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/s/${encodeURIComponent(token)}`;
}

export function toShareStatus(row: {
  share_token: string | null;
  share_expires_at: string | null;
  shared_to_plaza: boolean;
  shared_to_plaza_at: string | null;
}, origin: string): ProjectShareStatus {
  const enabled = Boolean(row.share_token);
  return {
    enabled,
    token: row.share_token,
    url: row.share_token ? buildShareUrl(origin, row.share_token) : null,
    expiresAt: enabled ? row.share_expires_at : null,
    expiresIn: enabled ? matchExpiresInPreset(row.share_expires_at) : null,
    sharedToPlaza: Boolean(row.shared_to_plaza),
    sharedToPlazaAt: row.shared_to_plaza_at,
  };
}

// Remaining DB helpers (getOwnedShareRow, upsertShare, clearShare, setPlaza,
// loadPublicSharePayload) are added in Task 3 once migration exists.
```

Keep the helper exports above in this task; add DB helpers in Task 3 in the same file.

- [ ] **Step 4: Run tests**

Run: `npx vitest run api/_lib/projectShare.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add api/_lib/projectShare.ts api/_lib/projectShare.test.ts
git commit -m "feat(share): add token and expiry helpers"
```

---

### Task 2: Database migration

**Files:**
- Create: `supabase/migrations/202608030002_add_project_share_fields.sql`

- [ ] **Step 1: Write migration**

```sql
-- Project share link + template plaza flag.
-- Author: Mike

alter table public.projects
  add column if not exists share_token text,
  add column if not exists share_expires_at timestamptz,
  add column if not exists shared_to_plaza boolean not null default false,
  add column if not exists shared_to_plaza_at timestamptz;

create unique index if not exists projects_share_token_uidx
  on public.projects (share_token)
  where share_token is not null;
```

No RLS policy changes: owners already update their rows; public reads go through service-role API only.

- [ ] **Step 2: Commit**

```bash
git add supabase/migrations/202608030002_add_project_share_fields.sql
git commit -m "feat(db): add project share and plaza columns"
```

---

### Task 3: Server share DB helpers

**Files:**
- Modify: `api/_lib/projectShare.ts`
- Modify: `api/_lib/projectShare.test.ts`

- [ ] **Step 1: Add pure tests for public validation helpers**

```ts
import { isShareExpired, isSharePubliclyAvailable } from './projectShare';

it('isShareExpired treats null expiry as never expired', () => {
  expect(isShareExpired(null, new Date())).toBe(false);
  expect(isShareExpired('2026-08-01T00:00:00.000Z', new Date('2026-08-03T00:00:00.000Z'))).toBe(true);
});

it('isSharePubliclyAvailable rejects trashed / missing token / expired', () => {
  expect(
    isSharePubliclyAvailable({
      share_token: 'abc',
      share_expires_at: null,
      status: 'draft',
    }),
  ).toBe(true);
  expect(
    isSharePubliclyAvailable({
      share_token: 'abc',
      share_expires_at: null,
      status: 'trashed',
    }),
  ).toBe(false);
  expect(
    isSharePubliclyAvailable({
      share_token: null,
      share_expires_at: null,
      status: 'draft',
    }),
  ).toBe(false);
  expect(
    isSharePubliclyAvailable({
      share_token: 'abc',
      share_expires_at: '2000-01-01T00:00:00.000Z',
      status: 'draft',
    }),
  ).toBe(false);
});

it('collectDocumentAssetRefs gathers backgrounds and images without duplicates', () => {
  const refs = collectDocumentAssetRefs({
    activeSlideId: 's1',
    selectedElementIds: [],
    slides: [
      {
        id: 's1',
        name: 'One',
        background: { image: { src: 'asset:user-assets/u1/bg.png', fit: 'cover' } },
        elements: [
          { id: 'e1', type: 'image', src: 'asset:user-assets/u1/bg.png' },
          { id: 'e2', type: 'image', src: 'asset:user-assets/u1/photo.png' },
          { id: 'e3', type: 'image', src: 'https://cdn.example.com/remote.png' },
        ],
      },
    ],
  } as never);

  expect(refs).toEqual([
    { bucket: 'user-assets', storagePath: 'u1/bg.png' },
    { bucket: 'user-assets', storagePath: 'u1/photo.png' },
  ]);
});
```

Import `collectDocumentAssetRefs` in the test and mark it `export` in the implementation. The `as never` cast keeps the fixture short; only the fields the function reads matter.

- [ ] **Step 2: Implement helpers + DB functions in `api/_lib/projectShare.ts`**

```ts
export function isShareExpired(
  expiresAt: string | null,
  now: Date = new Date(),
): boolean {
  if (!expiresAt) {
    return false;
  }
  const ms = new Date(expiresAt).getTime();
  return !Number.isFinite(ms) || ms <= now.getTime();
}

export function isSharePubliclyAvailable(row: {
  share_token: string | null;
  share_expires_at: string | null;
  status: string;
}): boolean {
  return Boolean(row.share_token)
    && row.status !== 'trashed'
    && !isShareExpired(row.share_expires_at);
}

type ShareRow = {
  id: string;
  user_id: string;
  name: string;
  type: 'poster' | 'deck';
  status: string;
  document_path: string | null;
  share_token: string | null;
  share_expires_at: string | null;
  shared_to_plaza: boolean;
  shared_to_plaza_at: string | null;
};

const SHARE_SELECT =
  'id, user_id, name, type, status, document_path, share_token, share_expires_at, shared_to_plaza, shared_to_plaza_at';

export async function getOwnedProjectShare(
  userId: string,
  projectId: string,
): Promise<ShareRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .select(SHARE_SELECT)
    .eq('id', projectId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return (data as ShareRow | null) ?? null;
}

export type UpsertShareResult =
  | { ok: true; status: ProjectShareStatus }
  | { ok: false; reason: 'not_found' | 'not_saved' };

export async function upsertProjectShare(input: {
  userId: string;
  projectId: string;
  expiresIn: ShareExpiresIn;
  origin: string;
}): Promise<UpsertShareResult> {
  const row = await getOwnedProjectShare(input.userId, input.projectId);
  if (!row || row.status === 'trashed') {
    return { ok: false, reason: 'not_found' };
  }
  // A link renders document_path; without it the recipient would only ever see a 404.
  if (!row.document_path) {
    return { ok: false, reason: 'not_saved' };
  }
  const token = row.share_token ?? createShareToken();
  const expiresAt = expiresAtFromPreset(input.expiresIn);
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .update({
      share_token: token,
      share_expires_at: expiresAt,
    })
    .eq('id', input.projectId)
    .eq('user_id', input.userId)
    .select(SHARE_SELECT)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return { ok: false, reason: 'not_found' };
  }
  return { ok: true, status: toShareStatus(data as ShareRow, input.origin) };
}

export async function clearProjectShare(
  userId: string,
  projectId: string,
): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .update({ share_token: null, share_expires_at: null })
    .eq('id', projectId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return Boolean(data);
}

export type PlazaShareResult = {
  sharedToPlaza: boolean;
  sharedToPlazaAt: string | null;
};

/** Plaza state is independent of the link, so this needs no request origin. */
export async function setProjectPlazaShare(input: {
  userId: string;
  projectId: string;
  shared: boolean;
}): Promise<PlazaShareResult | null> {
  const row = await getOwnedProjectShare(input.userId, input.projectId);
  if (!row || row.status === 'trashed') {
    return null;
  }
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .update({
      shared_to_plaza: input.shared,
      shared_to_plaza_at: input.shared ? new Date().toISOString() : null,
    })
    .eq('id', input.projectId)
    .eq('user_id', input.userId)
    .select('shared_to_plaza, shared_to_plaza_at')
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }
  return {
    sharedToPlaza: Boolean(data.shared_to_plaza),
    sharedToPlazaAt: (data.shared_to_plaza_at as string | null) ?? null,
  };
}

export type PublicSharePayload = {
  name: string;
  type: 'poster' | 'deck';
  document: CanvasDocument;
  assetUrlMap: Record<string, string>;
};

export async function loadPublicSharePayload(
  token: string,
): Promise<PublicSharePayload | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('projects')
    .select(SHARE_SELECT)
    .eq('share_token', token)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  const row = data as ShareRow | null;
  if (!row || !isSharePubliclyAvailable(row) || !row.document_path) {
    return null;
  }

  const admin = getSupabaseAdmin();
  const { data: file, error: downloadError } = await admin.storage
    .from(CANVAS_DOCUMENTS_BUCKET)
    .download(row.document_path);
  if (downloadError || !file) {
    return null;
  }

  const raw = JSON.parse(await file.text()) as unknown;
  const document = normalizeCanvasDocument(raw as CanvasDocument);
  const refs = collectDocumentAssetRefs(document);
  const assetUrlMap: Record<string, string> = {};

  for (const [bucket, paths] of groupRefsByBucket(refs)) {
    const { data: signed, error: signError } = await admin.storage
      .from(bucket)
      .createSignedUrls(paths, ASSET_SIGNED_URL_TTL_SECONDS);
    if (signError || !signed) {
      continue;
    }
    for (const entry of signed) {
      if (entry.path && entry.signedUrl) {
        assetUrlMap[assetRefKey({ bucket, storagePath: entry.path })] = entry.signedUrl;
      }
    }
  }

  return {
    name: row.name,
    type: row.type,
    document,
    assetUrlMap,
  };
}

/**
 * Server-side twin of `collectAssetRefs` in `src/lib/userAssets.ts`. Duplicated
 * deliberately: that module imports the browser Supabase client.
 */
export function collectDocumentAssetRefs(document: CanvasDocument): AssetRef[] {
  const seen = new Set<string>();
  const refs: AssetRef[] = [];

  const push = (src: string | undefined) => {
    if (!src) {
      return;
    }
    const ref = parseAssetSrc(src);
    if (!ref) {
      return;
    }
    const key = assetRefKey(ref);
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    refs.push(ref);
  };

  for (const slide of document.slides) {
    push(slide.background?.image?.src);
    for (const element of slide.elements) {
      if (element.type === 'image') {
        push(element.src);
      }
    }
  }

  return refs;
}

function groupRefsByBucket(refs: AssetRef[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const ref of refs) {
    const list = map.get(ref.bucket) ?? [];
    list.push(ref.storagePath);
    map.set(ref.bucket, list);
  }
  return map;
}
```

- [ ] **Step 3: Run helper tests**

Run: `npx vitest run api/_lib/projectShare.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add api/_lib/projectShare.ts api/_lib/projectShare.test.ts
git commit -m "feat(share): add server share and plaza helpers"
```

---

### Task 4: Owner share API routes

**Files:**
- Create: `server/api/projects/[id]/share.get.ts`
- Create: `server/api/projects/[id]/share.post.ts`
- Create: `server/api/projects/[id]/share.delete.ts`
- Create: `server/api/projects/[id]/plaza.post.ts`

Nitro dynamic params: `event.context.params.id` (see Nitro routing docs). Request origin: `new URL(event.req.url).origin` — if relative in local nitro, fall back to `event.req.headers.get('origin')` or `x-forwarded-host`.

- [ ] **Step 1: Implement GET share status**

```ts
// server/api/projects/[id]/share.get.ts
import { defineEventHandler } from 'nitro/h3';
import {
  getOwnedProjectShare,
  toShareStatus,
} from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

function requestOrigin(req: Request): string {
  const origin = req.headers.get('origin');
  if (origin) {
    return origin;
  }
  const url = new URL(req.url);
  return url.origin;
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }
  const projectId = event.context.params?.id;
  if (!projectId) {
    return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
  }
  try {
    const row = await getOwnedProjectShare(auth.user.id, projectId);
    if (!row || row.status === 'trashed') {
      return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json(toShareStatus(row, requestOrigin(event.req)));
  } catch (error) {
    console.error('[api/projects/share.get] failed', { error, projectId });
    return json({ code: 'SHARE_STATUS_FAILED', message: 'Could not load share status.' }, 500);
  }
});
```

- [ ] **Step 2: Implement POST create/update share**

```ts
// server/api/projects/[id]/share.post.ts
import { defineEventHandler } from 'nitro/h3';
import {
  parseExpiresIn,
  upsertProjectShare,
} from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

function requestOrigin(req: Request): string {
  return req.headers.get('origin') ?? new URL(req.url).origin;
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }
  const projectId = event.context.params?.id;
  if (!projectId) {
    return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
  }
  const body = await event.req.json().catch(() => null);
  const expiresIn = parseExpiresIn((body as { expiresIn?: unknown } | null)?.expiresIn);
  if (!expiresIn) {
    return json(
      { code: 'INVALID_EXPIRES_IN', message: 'expiresIn must be 1d, 7d, 30d, or forever.' },
      400,
    );
  }
  try {
    const result = await upsertProjectShare({
      userId: auth.user.id,
      projectId,
      expiresIn,
      origin: requestOrigin(event.req),
    });
    if (!result.ok) {
      return result.reason === 'not_saved'
        ? json(
            {
              code: 'PROJECT_NOT_SAVED',
              message: 'Save this canvas before sharing it.',
            },
            409,
          )
        : json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json({
      token: result.status.token,
      url: result.status.url,
      expiresAt: result.status.expiresAt,
    });
  } catch (error) {
    console.error('[api/projects/share.post] failed', { error, projectId });
    return json({ code: 'SHARE_UPDATE_FAILED', message: 'Could not update share link.' }, 500);
  }
});
```

- [ ] **Step 3: Implement DELETE clear share + POST plaza**

```ts
// server/api/projects/[id]/share.delete.ts
import { defineEventHandler } from 'nitro/h3';
import { clearProjectShare } from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }
  const projectId = event.context.params?.id;
  if (!projectId) {
    return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
  }
  try {
    const ok = await clearProjectShare(auth.user.id, projectId);
    if (!ok) {
      return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json({ ok: true });
  } catch (error) {
    console.error('[api/projects/share.delete] failed', { error, projectId });
    return json({ code: 'SHARE_CLEAR_FAILED', message: 'Could not turn off sharing.' }, 500);
  }
});
```

```ts
// server/api/projects/[id]/plaza.post.ts
import { defineEventHandler } from 'nitro/h3';
import { setProjectPlazaShare } from '../../../../api/_lib/projectShare';
import { authenticateRequest, json } from '../../../lib/http';

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }
  const projectId = event.context.params?.id;
  if (!projectId) {
    return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
  }
  const body = await event.req.json().catch(() => null);
  const shared = (body as { shared?: unknown } | null)?.shared;
  if (typeof shared !== 'boolean') {
    return json({ code: 'INVALID_BODY', message: 'shared must be a boolean.' }, 400);
  }
  try {
    const result = await setProjectPlazaShare({
      userId: auth.user.id,
      projectId,
      shared,
    });
    if (!result) {
      return json({ code: 'NOT_FOUND', message: 'Project not found.' }, 404);
    }
    return json(result);
  } catch (error) {
    console.error('[api/projects/plaza.post] failed', { error, projectId });
    return json({ code: 'PLAZA_UPDATE_FAILED', message: 'Could not update plaza sharing.' }, 500);
  }
});
```

- [ ] **Step 4: Smoke-check TypeScript**

Run: `npx tsc -b --pretty false 2>&1 | head -40`
Expected: no errors in new share route files

- [ ] **Step 5: Commit**

```bash
git add server/api/projects api/_lib/projectShare.ts
git commit -m "feat(share): add owner share and plaza API routes"
```

---

### Task 5: Public share API

**Files:**
- Create: `server/api/share/[token].get.ts`

- [ ] **Step 1: Implement public GET**

```ts
// server/api/share/[token].get.ts
import { defineEventHandler } from 'nitro/h3';
import { loadPublicSharePayload } from '../../../api/_lib/projectShare';
import { json } from '../../lib/http';

export default defineEventHandler(async (event) => {
  const token = event.context.params?.token;
  if (!token) {
    return json({ code: 'NOT_FOUND', message: 'Share link unavailable.' }, 404);
  }
  try {
    const payload = await loadPublicSharePayload(decodeURIComponent(token));
    if (!payload) {
      return json({ code: 'NOT_FOUND', message: 'Share link unavailable.' }, 404);
    }
    return json(payload);
  } catch (error) {
    console.error('[api/share.get] failed', { error });
    return json({ code: 'NOT_FOUND', message: 'Share link unavailable.' }, 404);
  }
});
```

Always return the same 404 message for missing/expired/trashed/storage errors.

- [ ] **Step 2: Commit**

```bash
git add server/api/share/[token].get.ts
git commit -m "feat(share): add public share document API"
```

---

### Task 6: Client share API + routes

**Files:**
- Create: `src/lib/projectShareClient.ts`
- Create: `src/lib/projectShareClient.test.ts`
- Modify: `src/lib/appRoutes.ts`
- Modify: `src/lib/appRoutes.test.ts`

- [ ] **Step 1: Failing route tests**

```ts
// append to src/lib/appRoutes.test.ts
it('treats /s/:token as a public share route', () => {
  expect(routes.SHARE_ROUTE_PREFIX).toBe('/s/');
  expect(routes.isShareRoute('/s/abc')).toBe(true);
  expect(routes.isShareRoute('/canvas/abc')).toBe(false);
  expect(routes.isProtectedRoute('/s/abc')).toBe(false);
  expect(routes.getShareTokenFromPath('/s/abc%2Fdef')).toBe('abc/def');
  expect(routes.getShareTokenFromPath('/projects')).toBeNull();
});
```

- [ ] **Step 2: Implement routes**

```ts
// src/lib/appRoutes.ts — add:
export const SHARE_ROUTE_PREFIX = '/s/';

export function getSharePath(token: string) {
  return `${SHARE_ROUTE_PREFIX}${encodeURIComponent(token)}`;
}

export function isShareRoute(pathname: string) {
  return pathname.startsWith(SHARE_ROUTE_PREFIX) && pathname.length > SHARE_ROUTE_PREFIX.length;
}

export function getShareTokenFromPath(pathname: string): string | null {
  if (!isShareRoute(pathname)) {
    return null;
  }
  return decodeURIComponent(pathname.slice(SHARE_ROUTE_PREFIX.length));
}
```

Do **not** add share routes to `isProtectedRoute`.

- [ ] **Step 3: Client helpers**

```ts
// src/lib/projectShareClient.ts
import { authHeaders } from './apiAuth';
import type { CanvasDocument } from './canvasModel';

export type ShareExpiresIn = '1d' | '7d' | '30d' | 'forever';

export type ProjectShareStatus = {
  enabled: boolean;
  token: string | null;
  url: string | null;
  expiresAt: string | null;
  expiresIn: ShareExpiresIn | null;
  sharedToPlaza: boolean;
  sharedToPlazaAt: string | null;
};

export type PublicSharePayload = {
  name: string;
  type: 'poster' | 'deck';
  document: CanvasDocument;
  assetUrlMap: Record<string, string>;
};

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as { message?: string };
  return payload.message ?? 'Request failed.';
}

export async function fetchProjectShareStatus(
  projectId: string,
): Promise<ProjectShareStatus> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/share`, {
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as ProjectShareStatus;
}

export async function createOrUpdateProjectShare(
  projectId: string,
  expiresIn: ShareExpiresIn,
): Promise<{ token: string; url: string; expiresAt: string | null }> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/share`, {
    method: 'POST',
    headers: await authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ expiresIn }),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as { token: string; url: string; expiresAt: string | null };
}

export async function clearProjectShareClient(projectId: string): Promise<void> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/share`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
}

export async function setProjectPlazaShared(
  projectId: string,
  shared: boolean,
): Promise<{ sharedToPlaza: boolean; sharedToPlazaAt: string | null }> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/plaza`, {
    method: 'POST',
    headers: await authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ shared }),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as {
    sharedToPlaza: boolean;
    sharedToPlazaAt: string | null;
  };
}

export async function fetchPublicShare(token: string): Promise<PublicSharePayload> {
  const response = await fetch(`/api/share/${encodeURIComponent(token)}`);
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return (await response.json()) as PublicSharePayload;
}
```

- [ ] **Step 4: Client unit test (mock fetch)**

```ts
// src/lib/projectShareClient.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createOrUpdateProjectShare } from './projectShareClient';

vi.mock('./apiAuth', () => ({
  authHeaders: vi.fn(async () => new Headers({ Authorization: 'Bearer t' })),
}));

describe('projectShareClient', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ token: 'tok', url: 'http://x/s/tok', expiresAt: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
  });

  it('POSTs expiresIn when creating a share link', async () => {
    const result = await createOrUpdateProjectShare('p1', '7d');
    expect(result.token).toBe('tok');
    expect(fetch).toHaveBeenCalledWith(
      '/api/projects/p1/share',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
```

- [ ] **Step 5: Run tests + commit**

Run: `npx vitest run src/lib/appRoutes.test.ts src/lib/projectShareClient.test.ts`

```bash
git add src/lib/appRoutes.ts src/lib/appRoutes.test.ts src/lib/projectShareClient.ts src/lib/projectShareClient.test.ts
git commit -m "feat(share): add client share helpers and public route helpers"
```

---

### Task 7: ShareDialog UI + CanvasPage wiring

**Files:**
- Create: `src/components/canvas/ShareDialog.tsx`
- Create: `src/components/canvas/ShareDialog.module.css`
- Modify: `src/pages/CanvasPage.tsx`

Mirror `DownloadDialog` structure (popover under the Share button).

- [ ] **Step 1: Implement ShareDialog**

Key behavior:
- On mount / open: `fetchProjectShareStatus(projectId)` → seed `expiresIn` from `status.expiresIn ?? '7d'`, plus `url`, `expiresAt`, `sharedToPlaza`
- Expiry segmented control: 1 day / 7 days / 30 days / Forever
- When `status.enabled`, always render the real expiry text from `expiresAt` (“Never expires” when null). `status.expiresIn` is only a best-effort chip preselection and is `null` for a link that no longer lines up with a preset — never derive the displayed expiry from the chip
- **Copy link**: `await onBeforeShare?.()` (persist the document — this is required, not optional, or the recipient gets a 404), then `createOrUpdateProjectShare`, then clipboard write; show inline “Copied” / error
- A `409 PROJECT_NOT_SAVED` response surfaces its server message (“Save this canvas before sharing it.”) inline
- **Turn off sharing** when `enabled`
- Plaza toggle calls `setProjectPlazaShared`
- Inline `statusMessage` string instead of a toast library (repo has no toast)

Props:

```ts
type ShareDialogProps = {
  projectId: string;
  onClose: () => void;
  /** Persist the canvas before minting a link; a link needs document_path. */
  onBeforeShare: () => Promise<void>;
};
```

CSS: clone spacing/typography from `DownloadDialog.module.css` into `ShareDialog.module.css` (menu width ~360–400px). Expiry row uses the same `.qualityRow` / `.qualityActive` pattern as Download quality chips.

- [ ] **Step 2: Wire CanvasPage**

Near download menu state:

```ts
const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
const shareMenuRef = useRef<HTMLDivElement | null>(null);
```

Share button:

```tsx
<div className={styles.downloadMenuAnchor} ref={shareMenuRef}>
  <button
    aria-expanded={isShareDialogOpen}
    aria-haspopup="dialog"
    className={`${styles.secondaryAction}${isShareDialogOpen ? ` ${styles.downloadMenuTriggerActive}` : ''}`}
    onClick={() => {
      setIsDownloadDialogOpen(false);
      setIsShareDialogOpen((open) => !open);
    }}
    type="button"
  >
    <Share2 size={14} />
    Share
  </button>
  {isShareDialogOpen ? (
    <ShareDialog
      projectId={project.id}
      onClose={() => setIsShareDialogOpen(false)}
      onBeforeShare={() => flushSaveRef.current()}
    />
  ) : null}
</div>
```

`flushSave` already exists at `src/pages/CanvasPage.tsx:579` and is mirrored into `flushSaveRef` right below it; call it through the ref so the dialog is not re-rendered by save-state churn. Do not invent a new save helper.

Add outside-click / Escape handling similar to the existing download dialog effect (`isDownloadDialogOpen` block ~lines 485–511): close share when pointerdown outside `shareMenuRef`.

- [ ] **Step 3: Manual sanity**

Run: `npx vitest run src/lib/projectShareClient.test.ts api/_lib/projectShare.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/components/canvas/ShareDialog.tsx src/components/canvas/ShareDialog.module.css src/pages/CanvasPage.tsx
git commit -m "feat(share): wire Share dialog on canvas toolbar"
```

---

### Task 8: Public SharedCanvasPage + App routing

**Files:**
- Create: `src/lib/sharedCanvasPager.ts`
- Create: `src/lib/sharedCanvasPager.test.ts`
- Create: `src/pages/SharedCanvasPage.tsx`
- Create: `src/pages/SharedCanvasPage.module.css`
- Modify: `src/App.tsx`

- [ ] **Step 1: Write the failing pager test**

The repo has no `@testing-library/react`, so the pager logic lives in a pure module and the page consumes it. Do not add a component-testing dependency for this feature.

```ts
// src/lib/sharedCanvasPager.ts
export function clampSharePageIndex(index: number, pageCount: number): number {
  return Math.min(Math.max(0, index), Math.max(0, pageCount - 1));
}

export function shouldShowSharePager(pageCount: number): boolean {
  return pageCount > 1;
}
```

```ts
// src/lib/sharedCanvasPager.test.ts
import { describe, expect, it } from 'vitest';
import { clampSharePageIndex, shouldShowSharePager } from './sharedCanvasPager';

describe('sharedCanvasPager', () => {
  it('hides pager for single page', () => {
    expect(shouldShowSharePager(1)).toBe(false);
    expect(shouldShowSharePager(3)).toBe(true);
  });
  it('clamps page index', () => {
    expect(clampSharePageIndex(-1, 3)).toBe(0);
    expect(clampSharePageIndex(9, 3)).toBe(2);
    expect(clampSharePageIndex(0, 0)).toBe(0);
  });
});
```

Run: `npx vitest run src/lib/sharedCanvasPager.test.ts`
Expected: FAIL (module not found), then PASS after the implementation above is saved.

- [ ] **Step 2: Implement SharedCanvasPage**

```tsx
// src/pages/SharedCanvasPage.tsx (structure)
export function SharedCanvasPage({ token }: { token: string }) {
  // fetchPublicShare(token)
  // states: loading | error | ready
  // pageIndex state; left/right buttons; keyboard ArrowLeft/ArrowRight
  // resolve artboard via resolveDocumentArtboard
  // fit zoom via computeFitZoom + ResizeObserver on stage
  // useCanvasFonts(document)
  // render slide background (getSlideBackgroundStyle + image layer)
  // clamp page index with clampSharePageIndex; show pager via shouldShowSharePager
  // map elements with CanvasElementView:
  //   interactionDisabled
  //   isSelected={false}
  //   showResizeHandles={false}
  //   zoomScale={zoom / 100}
  //   onPointerDown/Move/Up/Select no-ops
  //   displaySrc={resolveDisplaySrc(src, assetUrlMap)}
  // expired UI: title + short message, no stack trace
}
```

Reuse `CanvasElementView`, `getSlideBackgroundStyle`, `resolveDocumentArtboard`, `computeFitZoom`, `centerStageOnArtboard`, `resolveDisplaySrc`, `useCanvasFonts`. Do not write a second renderer — a parallel implementation would drift from both the editor and `canvasExport`.

`zoomScale` is required, not cosmetic: `CanvasElementView` forwards it to `EChartPreview`, which uses it to pick a device-pixel-ratio bucket. Omitting it renders blurry charts at non-100% fit zoom.

`resolveDisplaySrc` lives in `src/lib/userAssets.ts`, which is fine here — this is browser code.

- [ ] **Step 3: Wire App.tsx**

Import share route helpers. **Before** the `if (!session) return homePage` gate (and also while session exists):

```tsx
const shareToken = getShareTokenFromPath(pathname);
if (shareToken) {
  return <SharedCanvasPage token={shareToken} />;
}
```

Place this after auth-loading spinner, but **before** the unauthenticated AuthPage / home redirect for protected routes, so `/s/:token` works logged-out.

Also ensure the existing effect that stores protected destinations for unauthenticated users does **not** treat share routes as protected (already true if `isProtectedRoute` unchanged).

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/sharedCanvasPager.test.ts src/lib/appRoutes.test.ts api/_lib/projectShare.test.ts`

- [ ] **Step 5: Commit**

```bash
git add src/pages/SharedCanvasPage.tsx src/pages/SharedCanvasPage.module.css src/lib/sharedCanvasPager.ts src/lib/sharedCanvasPager.test.ts src/App.tsx
git commit -m "feat(share): add public read-only shared canvas page"
```

---

### Task 9: End-to-end verification checklist

- [ ] **Step 1: Apply migration** to the target Supabase project (local or hosted) before manual QA.

- [ ] **Step 2: Manual QA**
  1. Open a multi-page canvas → Share → default 7 days → Copy link → paste in private/incognito window → pages flip with ←/→
  2. Change expiry to Forever → copy again → same token in URL
  3. Turn off sharing → public URL shows unavailable
  4. Toggle plaza on/off → confirm DB `shared_to_plaza` / `shared_to_plaza_at`
  5. Single-page project → pager hidden
  6. Logged-out visitor can open `/s/:token`; `/canvas/:id` still requires auth
  7. A canvas containing an uploaded or AI-generated image renders that image for the logged-out visitor (proves `assetUrlMap` signing works)
  8. Edit the canvas after sharing, wait for autosave, reload the share URL → the change is visible (proves live, not snapshot)
  9. Reopen the Share dialog a day later → expiry text still shows the real date even though no preset chip matches

- [ ] **Step 3: Final test suite**

Run: `npx vitest run api/_lib/projectShare.test.ts src/lib/appRoutes.test.ts src/lib/projectShareClient.test.ts src/lib/sharedCanvasPager.test.ts`

- [ ] **Step 4: Commit any QA fixes** (only if needed)

---

## Spec coverage self-review

| Spec requirement | Task |
|------------------|------|
| `projects` share/plaza columns | Task 2 |
| Public token, no login | Tasks 5, 6, 8 |
| Live read-only document | Task 5 (`loadPublicSharePayload`) |
| Expiry presets 1d/7d/30d/forever (default 7d) | Tasks 1, 4, 7 |
| Keep token when changing expiry | Task 3 `upsertProjectShare` |
| Close share clears token | Tasks 3, 4, 7 |
| Plaza flag only | Tasks 3, 4, 7 |
| Owner GET/POST/DELETE share + plaza POST | Task 4 |
| Public GET by token + 404 shape | Task 5 |
| Share dialog UI | Task 7 |
| `/s/:token` read-only + pager | Task 8 |
| Do not widen listProjects | File Structure note |
| Asset signing for anonymous view | Tasks 3, 5 (`assetUrlMap`) |
| Reject sharing an unsaved project | Task 3 (`not_saved`), Task 4 (`409`), Task 7 (flush first) |
| Show real expiry, not just a preset chip | Task 7 |

## Placeholder / consistency check

- Types `ShareExpiresIn`, `ProjectShareStatus`, `UpsertShareResult`, `PlazaShareResult`, `PublicSharePayload` are aligned across `api/_lib/projectShare.ts` and `src/lib/projectShareClient.ts`.
- `setProjectPlazaShare` takes no `origin` and returns `PlazaShareResult`; its route passes the result straight through.
- `upsertProjectShare` returns a discriminated result, and the route maps `not_saved` → `409`, `not_found` → `404`.
- Server share code imports `src/lib/userAssetSrc` only; `collectDocumentAssetRefs` is the server-side twin of the browser `collectAssetRefs`.
- CanvasPage wiring calls the existing `flushSaveRef.current()`, not an invented helper.
- No TBD/TODO left in steps.
- Dynamic Nitro params via `event.context.params` per Nitro docs.
- No `@testing-library/react`; pager behavior is tested through `sharedCanvasPager`.
