# AI SVG Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a third AI Image `SVG` tab that uses the existing AI Gateway Sonnet model to generate, validate, persist, and insert safe SVG icons and illustrations.

**Architecture:** Keep text-to-SVG separate from raster generation through `/api/assets/generate-svg`. Shared option parsing and prompt building live in `aiSvgOptions.ts`; `svgGen.ts` owns the Sonnet call and one repair attempt; `svgSanitizer.ts` parses and rebuilds a strict whitelist before storage. The UI uses a focused `AiSvgPanel` while sharing the existing asset list and insertion flow.

**Tech Stack:** React 19, TypeScript 6, Nitro, AI SDK 6 `generateText`, AI Gateway Sonnet, `saxes`, Supabase Storage, Vitest.

---

### Task 1: Shared SVG input and prompt contract

**Files:**
- Create: `src/lib/aiSvgOptions.ts`
- Create: `src/lib/aiSvgOptions.test.ts`

- [ ] Write tests for valid input parsing, prompt length, enum rejection, icon `1:1` coercion, illustration ratios, brand hex colors, structured JSON user prompt, and the required system-prompt safety clauses.
- [ ] Run `npm test -- src/lib/aiSvgOptions.test.ts` and verify the module-not-found failure.
- [ ] Implement exported option arrays/types, `parseAiSvgGenerationBody`, `buildAiSvgSystemPrompt`, and `buildAiSvgUserPrompt` according to the approved spec.
- [ ] Run the focused test and verify it passes.

### Task 2: Safe SVG parser and whitelist rebuilder

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `src/lib/generation/svgSanitizer.ts`
- Create: `src/lib/generation/svgSanitizer.test.ts`

- [ ] Add current `saxes` through npm so it is a direct dependency.
- [ ] Write failing tests covering valid primitives/gradients/local references plus rejection of script, style, foreignObject, image, use, filters, event attributes, DOCTYPE, custom entities, external/data URLs, invalid IDs, invalid viewBox, non-finite values, excessive nesting/nodes/path sizes, and missing title/desc.
- [ ] Implement `extractSvgDocument` and `sanitizeAndValidateSvg` as a streaming parse plus safe XML reconstruction; expose structured validation issues and never return raw invalid markup.
- [ ] Run `npm test -- src/lib/generation/svgSanitizer.test.ts` and verify all cases pass.

### Task 3: Sonnet generation and one repair attempt

**Files:**
- Create: `src/lib/generation/svgGen.ts`
- Create: `src/lib/generation/svgGen.test.ts`

- [ ] Write failing AI SDK mocks for valid first output, fenced output, invalid-then-valid repair, two invalid outputs, `finishReason: length`, timeout, missing Gateway credentials, model fallback, and redacted logging.
- [ ] Implement `generateSvgAsset(input)` with `generateText`, `GENERATION_MODEL ?? 'anthropic/claude-sonnet-5'`, the shared prompts, 8,000 output tokens, temperature 0.6, timeout, extraction, sanitization, and one repair.
- [ ] Return `{ bytes: Buffer, mediaType: 'image/svg+xml' }`; map failures to `GenerationError` codes without leaking raw SVG to clients.
- [ ] Run `npm test -- src/lib/generation/svgGen.test.ts`.

### Task 4: API, persistence, credits, and database constraint

**Files:**
- Create: `server/api/assets/generate-svg.post.ts`
- Create: `server/api/assets/generate-svg.test.ts`
- Modify: `api/_lib/credits.ts`
- Modify: `src/lib/creditsStore.ts`
- Modify: `src/components/credits/creditLabels.ts`
- Modify: relevant credits tests under `src/components/credits/`
- Create: `supabase/migrations/202608090001_add_svg_generate_credit_type.sql`

- [ ] Write route tests for auth/input validation, `svg_generate` charging, one charge across repair, refund-compatible thrown failures, UTF-8 SVG upload, response shape, and balance header.
- [ ] Add `svg_generate: 5` to server/client credit types and labels, with `SVG generation` display text.
- [ ] Add a migration replacing `ai_request_logs_request_type_check` with the existing values plus `svg_generate`.
- [ ] Implement the route: authenticate, parse before charging, call `generateSvgAsset` inside `withCredits`, upload sanitized bytes as `image/svg+xml`, and return the standard asset response.
- [ ] Run focused route and credits tests.

### Task 5: Browser client

**Files:**
- Create: `src/lib/generateSvgUserAsset.ts`
- Create: `src/lib/generateSvgUserAsset.test.ts`

- [ ] Write tests for trimming/posting the SVG payload, auth headers, balance-header application, standard response parsing, and server error propagation.
- [ ] Implement `generateSvgUserAsset` against `/api/assets/generate-svg`, reusing the `GeneratedUserAsset` response shape.
- [ ] Run `npm test -- src/lib/generateSvgUserAsset.test.ts`.

### Task 6: Third AI Image tab and SVG controls

**Files:**
- Create: `src/components/canvas/AiSvgPanel.tsx`
- Create: `src/components/canvas/AiSvgPanel.test.ts`
- Modify: `src/components/canvas/AiImagePanel.tsx`
- Modify: `src/components/canvas/AiImagePanel.module.css`
- Modify: `src/components/canvas/AiImagePanel.editUi.test.ts`

- [ ] Write source/UI tests for `Generation / Editing / SVG` order, the independent panel, Type/Style/Complexity controls, locked icon ratio, illustration ratio picker, Ref Brand palette, no model/quality/format/reference controls, submit state, successful insertion, and shared-list refresh.
- [ ] Implement `AiSvgPanel` with existing CSS tokens, direct-child selectors, existing switch language, and `AiImageRatioPicker`.
- [ ] Extend `AiImagePanel` tab state/rendering and pass `activeBrand`, insertion callback, and a refresh callback without duplicating `UserAssetGrid`.
- [ ] Run focused component tests and lints for edited TSX/CSS files.

### Task 7: Full verification

**Files:**
- Verify all files above.

- [ ] Run focused SVG tests together.
- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Check IDE diagnostics for all edited TypeScript/TSX files.
- [ ] Inspect the final diff for accidental changes and confirm no unsafe raw SVG storage or inline DOM injection path exists.

No git commits are included because the user did not request commits.
