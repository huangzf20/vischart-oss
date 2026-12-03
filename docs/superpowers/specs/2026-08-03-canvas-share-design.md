# Canvas Share Design

**Date:** 2026-08-03  
**Author:** Mike  
**Status:** Draft for review  

## Goal

Enable canvas owners to share a project in two ways from the editor Share control:

1. **Share link** — a public, login-free, read-only rendering of the live canvas document, with a configurable link expiry and multi-page prev/next navigation.
2. **Share to template plaza** — set a project flag so a future plaza page can query shared templates. No plaza UI in this release.

## Non-goals (v1)

- Independent `project_shares` table or multiple concurrent share links per project
- Snapshot / frozen copy of the canvas at share time (v1 is always live/latest)
- Login-gated share viewing
- Template plaza listing, search, or moderation UI
- Password-protected links, view analytics, or per-recipient permissions
- Regenerating the token when only the expiry changes

## Decisions

| Topic | Choice |
|-------|--------|
| Access model | Public token URL; no login required |
| Content freshness | Live read-only — always loads the current project document |
| Storage model | Fields on `projects` (one active link per project) |
| Expiry UX | Presets: 1 day / 7 days / 30 days / forever (default **7 days**) |
| Expiry change | Updates `share_expires_at` only; keeps the same `share_token` |
| Template plaza | Boolean flag + timestamp only; toggle on/off from Share dialog |

## Data model

Migration on `public.projects`:

| Column | Type | Notes |
|--------|------|-------|
| `share_token` | `text` unique, nullable | `null` when sharing is off |
| `share_expires_at` | `timestamptz` nullable | `null` means forever (only valid when `share_token` is set) |
| `shared_to_plaza` | `boolean not null default false` | Plaza query flag |
| `shared_to_plaza_at` | `timestamptz` nullable | Set when shared; cleared when unshared |

Behavior:

- First successful “copy / create link” generates a cryptographically random token (`node:crypto` `randomBytes(16).toString('base64url')`, 22 URL-safe chars) and sets expiry from the selected preset. No new dependency is added.
- Changing expiry with an existing token updates `share_expires_at` only.
- Closing share sets `share_token` and `share_expires_at` to `null`.
- Sharing to plaza sets `shared_to_plaza = true` and `shared_to_plaza_at = now()`; unsharing sets `shared_to_plaza = false` and clears `shared_to_plaza_at`.
- Owner share/plaza writes go through the service-role client, always filtered by `.eq('user_id', auth.user.id)`, matching how other server endpoints in this repo mutate user rows. Browser-side RLS policies on `projects` are unchanged.

### Sharing requires a persisted document

A share link renders `document_path` from the private bucket, so a project whose document has never been uploaded (`document_path is null`) cannot produce a working link. The share endpoint therefore rejects such projects instead of handing back a URL that would 404 for the recipient. The editor flushes its pending save before requesting a link, so this only surfaces when persistence is unavailable (e.g. Supabase not configured).

Moving a project to trash (`status = 'trashed'`) makes any existing link stop resolving; the token is left untouched so restoring the project restores the link.

## API

### Owner (authenticated)

| Method | Path | Body | Result |
|--------|------|------|--------|
| `GET` | `/api/projects/:id/share` | — | Owner share status for dialog hydrate |
| `POST` | `/api/projects/:id/share` | `{ expiresIn: '1d' \| '7d' \| '30d' \| 'forever' }` | Create or update share; return `{ token, url, expiresAt }` |
| `DELETE` | `/api/projects/:id/share` | — | Clear `share_token` / `share_expires_at` |
| `POST` | `/api/projects/:id/plaza` | `{ shared: boolean }` | Update plaza flag (+ timestamp); returns `{ sharedToPlaza, sharedToPlazaAt }` |

`GET /api/projects/:id/share` response:

```ts
{
  enabled: boolean;
  token: string | null;
  url: string | null;
  expiresAt: string | null; // ISO, or null when forever / disabled
  expiresIn: '1d' | '7d' | '30d' | 'forever' | null; // best-effort preset match for UI
  sharedToPlaza: boolean;
  sharedToPlazaAt: string | null;
}
```

`expiresIn` is a best-effort match used to preselect a preset chip. When the remaining lifetime no longer lines up with a preset (a 7-day link opened two days later), it is `null` and the dialog shows the absolute `expiresAt` instead of forcing a selection.

Rules:

- Verify the caller owns the project; foreign or missing project → `404` (do not reveal existence via `403`).
- `POST` rejects projects with `document_path is null` → `409 { code: 'PROJECT_NOT_SAVED' }`. The endpoint never writes storage JSON itself; the editor flushes its save first.
- `url` uses the current request origin + `/s/${token}` when enabled.

### Public (unauthenticated)

| Method | Path | Result |
|--------|------|--------|
| `GET` | `/api/share/:token` | Validate token present and not expired; return render payload |

Validation:

- Unknown token → `404`
- `share_expires_at` in the past → `404` (same shape as unknown; do not leak existence)
- Project `status = 'trashed'` → `404`

Response shape (minimal, no owner PII):

```ts
{
  name: string;
  type: 'poster' | 'deck';
  document: CanvasDocument;              // current live document from private storage via admin
  assetUrlMap: Record<string, string>;   // asset ref key → short-lived signed URL
}
```

Server uses the Supabase admin client to:

1. Look up the project by `share_token`
2. Download `document_path` from the private `canvas-documents` bucket
3. Sign every `asset:` reference the document contains into `assetUrlMap`
4. Return parsed document JSON plus that map

`assetUrlMap` is required because images and slide backgrounds are stored as `asset:user-assets/...` refs in a private bucket. An anonymous viewer has no session to sign them with, so the server does it. Keys use the existing `assetRefKey` format (`<bucket>/<storagePath>`) and the page resolves them through the existing `resolveDisplaySrc` helper.

Server-side share code must import only from `src/lib/userAssetSrc.ts` (pure constants and parsers). `src/lib/userAssets.ts` pulls in the browser Supabase client, which depends on Vite-injected `__SUPABASE_URL__` globals and would break under Nitro.

`canvas-documents` stays private; the browser never receives a signed storage path for arbitrary browsing.

## Frontend

### Share dialog (editor)

- Wire the existing top-bar **Share** button (currently inert) to open a popover styled like `DownloadDialog`.
- Section 1 — Share link:
  - Expiry segmented control: 1d / 7d / 30d / forever (default 7d)
  - When a link already exists, show its actual expiry (`expiresAt` or “Never expires”) rather than relying on a preset chip being selected
  - Primary action: **Copy link** — flush the pending canvas save, then create-or-update, then clipboard write
  - Show current link preview when a token exists
  - Secondary: **Turn off sharing** when active
- Section 2 — Template plaza:
  - Toggle shared / not shared
  - Short copy: sharing marks the project for future plaza listing
- Errors: toast on API failure; if clipboard write fails, keep the URL visible for manual copy

Opening the dialog should load the project’s current share/plaza fields so the UI reflects existing state.

### Public read-only page

- Route: `/s/:token` — **not** a protected route (`isProtectedRoute` stays false for it).
- On load: `GET /api/share/:token`; on failure show a simple “link expired or unavailable” screen.
- Render the canvas document read-only:
  - Reuse `CanvasElementView` for every element type (charts, text, shapes, images) — do not write a second renderer, or it will drift from the editor and from export
  - Pass the fitted `zoomScale` through, since chart previews use it for device-pixel-ratio matching
  - No tool rail, inspectors, undo/redo, or edit affordances
  - Fit artboard to viewport (contain)
- Multi-page: left/right controls + page indicator (`n / total`); single-page hides pager.
- Optional keyboard: ← / → for page changes when multiple slides exist.

### Client model touchpoints

- Do **not** widen `listProjects` / `PROJECT_SELECT` with `share_token`. The Share dialog hydrates exclusively via owner `GET /api/projects/:id/share`.
- Public viewers only ever learn about a document through `GET /api/share/:token`.

## Error handling

| Case | Behavior |
|------|----------|
| Unauthenticated owner API | `401` |
| Not owner / unknown project | `404` |
| Share requested for an unsaved project | `409 PROJECT_NOT_SAVED` with a “save first” message |
| Invalid / expired / trashed public token | `404` + expired UI |
| Missing or unreadable document in storage | `404` with the same expired UI (never expose storage errors) |
| Clipboard failure | Keep URL in dialog; show inline “copy failed” message |

The public endpoint returns one uniform `404` body for every failure so a caller cannot distinguish “never existed” from “expired” from “trashed”. The repo has no toast system, so the Share dialog reports status inline.

## Testing

- Expiry preset → `share_expires_at` mapping (`forever` → `null`) and the reverse best-effort match.
- Token generation: URL-safe, ≥21 chars, non-repeating.
- Public availability predicate: valid, expired, missing token, trashed project.
- Route helpers: `/s/:token` is not protected; canvas routes remain protected.
- Pager helpers: pager hidden for single-page documents, page index clamped at both ends.

The repo has no `@testing-library/react`, so page-level behavior is covered through extracted pure helpers plus the manual QA pass rather than by adding a component-testing dependency.

## Rollout notes

- Apply Supabase migration before deploying API that writes the new columns.
- Existing projects default to no share and `shared_to_plaza = false`.
- Template plaza product can later query `shared_to_plaza = true` (and optionally join preview paths); out of scope here.
- AI-generated documents can embed base64 imagery, so a share payload may reach several MB. Signed asset URLs expire (currently one hour), so the response must not be cached publicly; treat it as per-request data.
- Token entropy is 128 bits, which makes enumeration impractical, so no rate limiting is added in v1.
