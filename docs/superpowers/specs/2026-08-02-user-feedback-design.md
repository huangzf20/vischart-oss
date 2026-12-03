# User Feedback Form

**Date:** 2026-08-02  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Users need a way to report product issues (especially map boundary lag) without leaving the app. Today the map inspector tip links to a hard-coded `mailto:`, and there is no in-app feedback entry from the account menu.

## Goals

1. Signed-in users can submit feedback via a modal form: contact email, message body, optional single attachment (any file, ≤ 10MB).
2. Persist each submission in a backend table; store attachments in private Supabase Storage.
3. Enforce a server-side limit of **5 feedbacks per user per UTC calendar day**.
4. On success, show a thank-you state, then auto-close the modal (~1.5s).
5. Entry points:
   - Account avatar dropdown → “Send feedback”
   - Map properties notice: replace the mailto email with a control that opens the same feedback modal
6. Modal chrome matches **Credit history** (`CreditHistoryModal` backdrop / header / close / surface tokens).

## Non-Goals

- Email notifications to admins
- Admin UI / moderation tooling
- Anonymous / unauthenticated submission (canvas and account menu assume signed-in users)
- Tracking entry source (`map_notice` vs `account_menu`)
- Multiple attachments
- Client-direct Storage uploads for feedback files

## Decision (locked)

**Approach:** Server multipart API + dedicated Storage bucket (Approach A)

| Topic | Choice |
| --- | --- |
| Auth | Required; `authenticateRequest` |
| Transport | `POST /api/feedback` multipart/`FormData` |
| Attachment types | Any file (no mime allowlist) |
| Attachment size | ≤ 10MB; at most one file |
| Daily limit | 5 per `user_id` per UTC day |
| Insert path | Service role only (no client insert) |
| Modal style | Mirror `CreditHistoryModal` |

## Data Model

Migration: `supabase/migrations/202608020002_add_user_feedback.sql` (name may bump if another migration lands first).

### Table `public.user_feedback`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | `gen_random_uuid()` |
| `user_id` | uuid NOT NULL | → `profiles(id)` ON DELETE CASCADE |
| `email` | text NOT NULL | Contact email; prefilled from auth user, editable |
| `content` | text NOT NULL | Feedback body; 1–5000 chars after trim |
| `attachment_bucket` | text NULL | Set when a file was uploaded |
| `attachment_path` | text NULL | Storage object path |
| `attachment_media_type` | text NULL | Reported content type |
| `attachment_byte_size` | integer NULL | Bytes |
| `attachment_filename` | text NULL | Original client filename (sanitized for storage path) |
| `created_at` | timestamptz NOT NULL | UTC `now()` |

Index: `(user_id, created_at desc)`.

RLS: enable RLS; policy allows users to **SELECT** their own rows only. Inserts/updates go through the API with the service role (no authenticated INSERT policy), so clients cannot bypass the daily limit.

### Storage bucket `feedback-attachments`

- Private
- `file_size_limit = 10485760` (10MB)
- No `allowed_mime_types` restriction
- Object path: `{user_id}/{feedback_id}/{sanitized_filename}`
- No end-user Storage policies; only service role reads/writes

## API

### `POST /api/feedback`

Handler: `server/api/feedback.post.ts`  
Shared helpers (validation / sanitize / daily count query): `api/_lib/feedback.ts`

**Request (multipart):**

| Field | Required | Rules |
| --- | --- | --- |
| `email` | yes | Non-empty; basic email shape check |
| `content` | yes | Trimmed length 1–5000 |
| `attachment` | no | Single `File`/`Blob`; size ≤ 10MB |

**Flow:**

1. Authenticate bearer token.
2. Parse and validate form fields (and optional file).
3. Count rows for `user_id` where `created_at >=` start of current UTC day. If count ≥ 5 → `429` `{ code: 'FEEDBACK_DAILY_LIMIT', message: ... }`.
4. Insert `user_feedback` row (attachment columns null).
5. If attachment present: upload to Storage, then update attachment columns. On upload/update failure: delete Storage object (if any) and delete the row; return `500`.
6. Return `200` `{ ok: true }`.

**Other error codes:**

| Status | Code | When |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | Missing/invalid session |
| 400 | `VALIDATION_ERROR` | Bad email/content/file |
| 429 | `FEEDBACK_DAILY_LIMIT` | Over daily cap |
| 500 | `FEEDBACK_FAILED` | Unexpected / Storage / DB |

## Frontend

### `FeedbackModal`

- Location: `src/components/feedback/FeedbackModal.tsx` (+ CSS module)
- Visual: same portal backdrop, modal shell, header, close button patterns as `CreditHistoryModal`
- Fields:
  - Email (default `user.email`, editable)
  - Message (textarea)
  - Attachment (optional file input; show selected name + clear; client-side 10MB check)
- Submit disabled while in-flight
- Success: replace body with thank-you copy; after ~1.5s call `onClose`
- Escape and backdrop click close (including during thank-you)
- Inline errors for validation / 429 / generic failure

### Client helper

`src/lib/submitFeedback.ts` — builds `FormData`, uses `authHeaders()`, maps non-OK responses to thrown errors with server `message` when present.

### Entry points

1. **`AccountMenu`** — menu item “Send feedback” (icon e.g. `MessageSquare`); opens `FeedbackModal`; closes the dropdown when opening.
2. **`ElementInspector` map notice** — remove `MAP_NOTICE_EMAIL` / `mailto:`; copy becomes a prompt to send feedback; the contact control opens `FeedbackModal` instead of launching the mail client. Modal state lives in `ElementInspector` (or a tiny shared opener if duplication becomes noisy).

## Testing

- Unit tests for validation helpers and UTC day-window / limit decision in `api/_lib/feedback.test.ts`
- Light client test for `submitFeedback` FormData / error mapping if the pattern matches nearby clients
- No full E2E in this scope

## Out of scope follow-ups

- Admin inbox / Slack notify
- Per-feedback status workflow (`new` / `triaged`)
- Softening attachment mime scanning beyond size checks
