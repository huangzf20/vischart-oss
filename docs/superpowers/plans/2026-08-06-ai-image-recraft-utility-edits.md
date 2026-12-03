# AI Image Recraft Utility Edits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Remove BG, To SVG, and Upscale actions to AI Image Edit using Recraft’s native API, with 5-credit pricing and persisted edit results.

**Architecture:** Keep the existing `/api/assets/generate` entry point. Recraft utility actions branch and return before all AI Gateway model/reference logic, call a focused native Recraft client, then reuse `uploadUserAsset`; existing GPT/Gemini edits remain unchanged.

**Tech Stack:** React 19, TypeScript 6, Nitro, Vitest, Supabase/PostgreSQL, Recraft REST API.

---

## File map

- Create `src/lib/generation/recraftNative.ts`: endpoint mapping, response normalization, byte/media-type handling.
- Create `src/lib/generation/recraftNative.test.ts`: deterministic mocked API tests.
- Modify `src/lib/generation/imageGen.ts`: export the existing byte-based media type resolver.
- Modify `src/lib/aiImageOptions.ts` and tests: six edit actions, utility predicates, labels, SVG-source detection.
- Modify `src/components/canvas/AiImageEditForm.tsx`: 2×3 action UI, hide prompt, raster-only disabling, return selected action.
- Modify `src/components/canvas/AiImagePanel.tsx` and `AiAssistantPanel.tsx`: propagate source media type and utility history labels.
- Modify `src/lib/aiImageEditHistory.ts` and tests: optional custom version label.
- Modify `server/api/assets/generate.post.ts`: early Recraft utility branch and asset persistence.
- Modify `api/_lib/credits.ts`, `src/lib/creditsStore.ts`, credits UI, and tests: `image_utility: 5`.
- Create `src/components/credits/CreditsPricing.test.ts`: pricing label/order source contract.
- Create `supabase/migrations/202608060003_add_image_utility_credit_type.sql`: database CHECK update.
- Modify `.env.example`: document `RECRAFT_API_TOKEN`.

### Task 1: Shared action model and edit history labels

**Files:**
- Modify: `src/lib/aiImageOptions.ts:137-183`
- Modify: `src/lib/aiImageOptions.test.ts:136-205`
- Modify: `src/lib/aiImageEditHistory.ts:28-41`
- Modify: `src/lib/aiImageEditHistory.test.ts:22-38`

- [ ] **Step 1: Write failing action/helper tests**

Add expectations for:

```ts
expect(AI_IMAGE_EDIT_ACTIONS.map(({ label, value }) => ({ label, value }))).toEqual([
  { label: 'Enhance', value: 'enhance' },
  { label: 'Expand', value: 'expand' },
  { label: 'Restyle', value: 'restyle' },
  { label: 'Remove BG', value: 'remove_bg' },
  { label: 'To SVG', value: 'vectorize' },
  { label: 'Upscale', value: 'upscale' },
]);
expect(isRecraftUtilityAction('remove_bg')).toBe(true);
expect(isRecraftUtilityAction('vectorize')).toBe(true);
expect(isRecraftUtilityAction('upscale')).toBe(true);
expect(isRecraftUtilityAction('enhance')).toBe(false);
expect(aiImageEditActionLabel('remove_bg')).toBe('Remove BG');
expect(isSvgAiImageSource({ dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' })).toBe(true);
expect(isSvgAiImageSource({ url: 'https://cdn.example/a.svg?x=1' })).toBe(true);
expect(isSvgAiImageSource({ mediaType: 'image/png', url: 'https://cdn.example/a.png' })).toBe(false);
```

Add a history assertion:

```ts
expect(
  appendEditVersion([original], {
    src: 'asset:user-assets/u1/b.svg',
    preview: 'https://cdn.example/b.svg',
    label: 'To SVG',
  })[1]?.label,
).toBe('To SVG');
```

- [ ] **Step 2: Run focused tests and verify RED**

Run:

```bash
npx vitest run src/lib/aiImageOptions.test.ts src/lib/aiImageEditHistory.test.ts
```

Expected: FAIL because the utility actions/helpers and custom label option do not exist.

- [ ] **Step 3: Implement minimal shared helpers**

Use these public shapes:

```ts
export type AiImageEditAction =
  | 'enhance'
  | 'expand'
  | 'restyle'
  | 'remove_bg'
  | 'vectorize'
  | 'upscale';

export function isRecraftUtilityAction(
  action: AiImageEditAction | null | undefined,
): action is 'remove_bg' | 'vectorize' | 'upscale';

export function aiImageEditActionLabel(
  action: AiImageEditAction | null | undefined,
): string | undefined;

export function isSvgAiImageSource(source: {
  dataUrl?: string;
  mediaType?: string;
  url?: string;
}): boolean;
```

Update `appendEditVersion` to accept `label?: string` and use `options.label ?? \`Edit ${editIndex}\``.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run the same Vitest command. Expected: both files PASS.

### Task 2: Native Recraft client

**Files:**
- Create: `src/lib/generation/recraftNative.ts`
- Create: `src/lib/generation/recraftNative.test.ts`
- Modify: `src/lib/generation/imageGen.ts:37-52`

- [ ] **Step 1: Write failing client tests**

Test with injected/mock `fetch`:

```ts
expect(recraftPathForAction('remove_bg')).toBe('/images/removeBackground');
expect(recraftPathForAction('vectorize')).toBe('/images/vectorize');
expect(recraftPathForAction('upscale')).toBe('/images/crispUpscale');
```

Cover these response bodies independently:

```ts
{ image: { b64_json: PNG_BASE64 } }
{ image: { url: `data:image/svg+xml;base64,${SVG_BASE64}` } }
{ image: { url: SVG_BASE64 } }
{ image: { url: 'https://cdn.recraft.example/result.png' } }
```

Assert the request uses Bearer auth, JSON `image_url`, and `response_format: 'b64_json'`. Assert missing token and non-2xx provider responses reject with readable errors.

- [ ] **Step 2: Run client tests and verify RED**

Run:

```bash
npx vitest run src/lib/generation/recraftNative.test.ts
```

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the client**

Export `resolveMediaType` from `imageGen.ts`. Implement:

```ts
export type RecraftUtilityAction = Extract<
  AiImageEditAction,
  'remove_bg' | 'vectorize' | 'upscale'
>;

export function recraftPathForAction(action: RecraftUtilityAction): string;

export async function runRecraftUtility(options: {
  action: RecraftUtilityAction;
  imageUrl: string;
  token?: string;
}): Promise<GeneratedImage>;
```

Normalize `b64_json`, data URL, raw base64, and HTTP URL into bytes. For URL fallback, enforce HTTP(S), check `response.ok`, and use its `content-type` only as a declaration; always pass bytes through `resolveMediaType`. Do not log tokens or image payloads.

- [ ] **Step 4: Run client tests and verify GREEN**

Run the focused client test. Expected: PASS.

### Task 3: Credit pricing and database constraint

**Files:**
- Modify: `api/_lib/credits.ts:9-25`
- Modify: `api/_lib/credits.test.ts:75-95`
- Modify: `src/lib/creditsStore.ts:11-18`
- Modify: `src/components/credits/CreditsBadge.tsx:11-25`
- Modify: `src/components/credits/CreditHistoryModal.tsx:17-23`
- Create: `src/components/credits/CreditsPricing.test.ts`
- Create: `supabase/migrations/202608060003_add_image_utility_credit_type.sql`
- Modify: `.env.example`

- [ ] **Step 1: Write failing pricing/UI tests**

Update the expected cost table with:

```ts
image_utility: 5,
```

Create `CreditsPricing.test.ts` using `readFileSync` (matching existing source-contract tests) to assert the badge and history labels contain `image_utility: 'Image utility'`, the badge order includes `image_utility`, and the new migration CHECK list contains `'image_utility'`.

- [ ] **Step 2: Run focused tests and verify RED**

Run:

```bash
npx vitest run api/_lib/credits.test.ts src/components/credits/CreditsPricing.test.ts
```

Expected: FAIL because the new request type is absent.

- [ ] **Step 3: Implement pricing and migration**

Add `image_utility` to all server/client request-type unions and UI records. Add:

```sql
-- Allow Recraft utility image operations to be logged separately.
-- Author: Mike
alter table public.ai_request_logs
  drop constraint if exists ai_request_logs_request_type_check;

alter table public.ai_request_logs
  add constraint ai_request_logs_request_type_check
  check (
    request_type in (
      'text_rewrite',
      'chart_assistant',
      'image_generate',
      'image_edit',
      'image_utility',
      'compose_pages'
    )
  );
```

Add `RECRAFT_API_TOKEN=` to `.env.example`.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run the same focused tests. Expected: PASS.

### Task 4: Server utility branch and persisted outputs

**Files:**
- Modify: `server/api/assets/generate.post.ts:141-300`
- Create: `server/api/assets/generate.recraft.test.ts`

- [ ] **Step 1: Write a failing route integration/source test**

Assert the handler:

- recognizes `remove_bg`, `vectorize`, and `upscale`;
- requires exactly one source reference;
- calls `runRecraftUtility` and charges `image_utility`;
- returns before `resolveAiImageModelForQuality`, `maxReferenceImagesForModel`, and `generateImageAsset`;
- passes the Recraft bytes/media type to `uploadUserAsset`;
- removes the old vectorize `UNSUPPORTED` response.

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
npx vitest run server/api/assets/generate.recraft.test.ts
```

Expected: FAIL because no utility branch exists and vectorize is rejected.

- [ ] **Step 3: Implement the early utility branch**

Parse `action` before assigning a Gateway model. For a utility action:

```ts
const source = referenceImages[0];
const imageUrl =
  typeof source?.dataUrl === 'string' && source.dataUrl
    ? source.dataUrl
    : typeof source?.url === 'string'
      ? source.url
      : null;
```

Reject missing source with `NO_INPUT`. Reject SVG for `vectorize`/`upscale` based on the shared SVG helper. Inside `withCredits({ type: 'image_utility' })`, call `runRecraftUtility`, upload its bytes with the action label as `prompt`, build the existing `GeneratedUserAsset` response, and return it with the credits header. Keep utility errors in the existing `IMAGE_FAILED`/refund path.

- [ ] **Step 4: Run server and existing edit tests**

Run:

```bash
npx vitest run server/api/assets/generate.recraft.test.ts src/lib/aiImageEditRequest.test.ts api/_lib/credits.test.ts
```

Expected: PASS.

### Task 5: Edit UI, source restrictions, and history labels

**Files:**
- Modify: `src/components/canvas/AiImageEditForm.tsx:28-250`
- Modify: `src/components/canvas/AiImagePanel.tsx:54-63,179-239,303-317,530-540`
- Modify: `src/components/canvas/AiAssistantPanel.tsx:106-142`
- Modify: `src/components/canvas/AiImagePanel.editUi.test.ts`
- Modify: `src/components/canvas/AiAssistantPanel.imageEdit.test.ts`

- [ ] **Step 1: Write failing UI tests**

Assert:

- six short action labels appear;
- `isRecraftUtilityAction(editAction)` gates the textarea;
- utility actions can Apply without prompt;
- SVG source disables To SVG and Upscale but leaves Remove BG enabled;
- `onResult` receives the selected action;
- assistant history passes the utility label to `appendEditVersion`.

- [ ] **Step 2: Run focused UI tests and verify RED**

Run:

```bash
npx vitest run src/components/canvas/AiImagePanel.editUi.test.ts src/components/canvas/AiAssistantPanel.imageEdit.test.ts
```

Expected: FAIL on missing utility UI behavior.

- [ ] **Step 3: Implement UI behavior**

Extend `AiImageEditSource`/`PanelImage` with `mediaType?: string`, passing it from selected assets/files where known and retaining URL/data-URL fallback detection.

Change the result callback to:

```ts
onResult: (
  generated: GeneratedUserAsset,
  action: AiImageEditAction | null,
) => void | Promise<void>;
```

For utility actions:

- hide textarea and all GPT/Gemini controls;
- keep Apply as the explicit trigger;
- disable raster-only actions for SVG sources with an explanatory title;
- call `onResult(generated, editAction)`.

In `AiAssistantPanel`, derive `aiImageEditActionLabel(action)` and pass it to `appendEditVersion`. Keep ordinary edits labeled `Edit N`.

- [ ] **Step 4: Run focused UI tests and verify GREEN**

Run the focused UI tests plus history tests. Expected: PASS.

### Task 6: Full verification and opt-in live smoke test

**Files:**
- Create: `src/lib/generation/recraftNative.integration.test.ts`

- [ ] **Step 1: Add an opt-in smoke test**

Guard with both `RUN_RECRAFT_API_TESTS === '1'` and `RECRAFT_API_TOKEN`. Use a committed raster fixture under `public/chart-previews/` and call all three actions. Assert non-empty bytes; assert vectorize is SVG; assert Remove BG/Upscale are recognized image media types. The default suite must skip without consuming API units.

- [ ] **Step 2: Run all automated tests**

Run:

```bash
npm test
```

Expected: exit 0, no failed tests.

- [ ] **Step 3: Run typecheck/build**

Run:

```bash
npm run build
```

Expected: exit 0.

- [ ] **Step 4: Check edited-file diagnostics**

Run IDE lint diagnostics for every modified TypeScript/TSX file. Expected: no new diagnostics.

- [ ] **Step 5: Run live smoke only when credentials are present**

Run:

```bash
RUN_RECRAFT_API_TESTS=1 npx vitest run src/lib/generation/recraftNative.integration.test.ts
```

Expected with a valid token: three endpoint tests PASS. If the token is unavailable, report the smoke test as skipped rather than claiming live API verification.

## Self-review

- Spec coverage: all three actions, 2×3 UI, hidden prompt, Apply trigger, 5-credit type, migration, SVG rules, response variants, persistence, history labels, env documentation, and opt-in smoke coverage map to explicit tasks.
- Placeholder scan: no TBD/TODO/“implement later” steps.
- Type consistency: utility action names are `remove_bg | vectorize | upscale`; result callback carries `AiImageEditAction | null`; media handling returns the existing `GeneratedImage`.
