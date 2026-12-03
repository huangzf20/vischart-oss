# Editable Poster Slot Protocol Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace draft-image → layer-decomposition generation with a slot protocol (text / chart / hero / background), delete the old draft path, and keep the existing canvas editor as the edit surface.

**Architecture:** `Content Plan` → `PosterSlotProtocol` (LLM JSON, no image) → materialize bg + optional hero → compose `CanvasDocument`. Decorations bake into background. Text/chart never go through image models. No HTML DSL; no draft reverse-engineering.

**Tech Stack:** TypeScript, Zod, Vercel AI SDK (`generateObject` / `generateImage`), Vitest, existing `canvasModel` compose helpers.

**Spec:** `docs/superpowers/specs/2026-07-19-editable-poster-slots-design.md`

---

## File map

| File | Responsibility |
| --- | --- |
| `src/lib/generation/types.ts` | Replace `PageLayerPlan` stack with `PosterSlotProtocol` + `PageSlotAssets` |
| `src/lib/generation/slotProtocolSchema.ts` | **Create** — Zod schema for protocol |
| `src/lib/generation/slotProtocol.ts` | **Create** — LLM generate + normalize/validate |
| `src/lib/generation/slotProtocol.test.ts` | **Create** — validation / normalize tests |
| `src/lib/generation/fallbackLayout.ts` | Rewrite to emit `PosterSlotProtocol` |
| `src/lib/generation/fallbackLayout.test.ts` | **Create** — fallback shape tests |
| `src/lib/generation/prompts.ts` | Remove draft/designer/layer-decomp prompts; add slot-protocol prompts |
| `src/lib/generation/pageAssets.ts` | Materialize bg + hero only (rename types) |
| `src/lib/generation/pageComposer.ts` | Compose from protocol slots |
| `src/lib/generation/pageComposer.test.ts` | **Create** — compose element kinds |
| `src/lib/generation/runPipeline.ts` | Wire new stages; delete draft debug |
| **Delete** `src/lib/generation/draftImage.ts` | Draft image stage |
| **Delete** `src/lib/generation/designPrompt.ts` | Design-prompt LLM for drafts |
| **Delete** `src/lib/generation/layerPlan.ts` | Draft multimodal layer analysis |
| **Delete** `src/lib/generation/layerPlanSchema.ts` | Old open layer schema |

---

### Task 1: Types — `PosterSlotProtocol`

**Files:**
- Modify: `src/lib/generation/types.ts`
- Create: `src/lib/generation/slotProtocolSchema.ts`
- Create: `src/lib/generation/slotProtocol.test.ts` (schema parse smoke only in this task)

- [ ] **Step 1: Write failing schema smoke test**

Create `src/lib/generation/slotProtocol.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { PosterSlotProtocolSchema } from './slotProtocolSchema';

describe('PosterSlotProtocolSchema', () => {
  it('accepts a minimal valid protocol', () => {
    const parsed = PosterSlotProtocolSchema.parse({
      version: 1,
      background: { kind: 'color', color: '#fffaf2' },
      texts: [
        {
          box: { x: 0.1, y: 0.05, width: 0.8, height: 0.1 },
          role: 'headline',
          content: 'Hello',
          style: {
            fontFamily: 'Inter',
            fontSize: 48,
            fontWeight: 800,
            color: '#182231',
            align: 'left',
          },
        },
      ],
      charts: [],
    });
    expect(parsed.version).toBe(1);
    expect(parsed.hero).toBeUndefined();
  });

  it('rejects more than one hero via normalize caps (schema allows optional hero object only)', () => {
    const parsed = PosterSlotProtocolSchema.parse({
      version: 1,
      background: { kind: 'color', color: '#000000' },
      hero: {
        box: { x: 0.55, y: 0.2, width: 0.35, height: 0.5 },
        subject: 'cup',
        prompt: 'coffee cup isolated',
        fit: 'contain',
      },
      texts: [],
      charts: [],
    });
    expect(parsed.hero?.subject).toBe('cup');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/lib/generation/slotProtocol.test.ts`

Expected: FAIL — module / schema missing.

- [ ] **Step 3: Replace layer-plan types in `types.ts`**

Remove `TextLayer`, `ChartLayer`, `ImageLayer`, `VectorLayer`, `PageLayer`, `PageLayerPlan`, `PageAssets`.

Add (keep `LayerBox` / rename comment to NormBox alias if desired):

```ts
export type NormBox = {
  height: number;
  width: number;
  x: number;
  y: number;
};

/** @deprecated alias — prefer NormBox */
export type LayerBox = NormBox;

export type TextSlotStyle = {
  align: 'center' | 'left' | 'right';
  color: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
};

export type TextSlot = {
  box: NormBox;
  content: string;
  role: 'body' | 'caption' | 'headline' | 'stat' | 'subheadline';
  style: TextSlotStyle;
};

export type ChartSlot = {
  box: NormBox;
  chartType: ChartKind;
  dataIndex: number;
  seriesLabel?: string;
  title?: string;
};

export type HeroSlot = {
  box: NormBox;
  fit: 'contain' | 'cover';
  prompt: string;
  subject: string;
};

export type BackgroundSlot =
  | { color: string; kind: 'color' }
  | { kind: 'image'; prompt: string };

export type PosterSlotProtocol = {
  background: BackgroundSlot;
  charts: ChartSlot[];
  hero?: HeroSlot;
  texts: TextSlot[];
  version: 1;
};

export type PageSlotAssets = {
  backgroundSrc: string | null;
  heroSrc: string | null;
};
```

- [ ] **Step 4: Create `slotProtocolSchema.ts`**

```ts
import { z } from 'zod';
import { CHART_KINDS } from '../chartTypes';

const MODEL_BOX_OVERFLOW_LIMIT = 1.25;

const boxSchema = z.object({
  x: z.number().min(-0.25).max(MODEL_BOX_OVERFLOW_LIMIT),
  y: z.number().min(-0.25).max(MODEL_BOX_OVERFLOW_LIMIT),
  width: z.number().min(0).max(MODEL_BOX_OVERFLOW_LIMIT),
  height: z.number().min(0).max(MODEL_BOX_OVERFLOW_LIMIT),
});

const textSlotSchema = z.object({
  box: boxSchema,
  content: z.string().min(1).max(280),
  role: z.enum(['headline', 'subheadline', 'body', 'stat', 'caption']),
  style: z.object({
    align: z.enum(['left', 'center', 'right']),
    color: z.string().min(4).max(24),
    fontFamily: z.string().min(1).max(80),
    fontSize: z.number().int().min(8).max(96),
    fontWeight: z.number().int().min(300).max(900),
  }),
});

const chartSlotSchema = z.object({
  box: boxSchema,
  chartType: z.enum(CHART_KINDS),
  dataIndex: z.number().int().min(0).max(11),
  title: z.string().min(1).max(100).optional(),
  seriesLabel: z.string().min(1).max(40).optional(),
});

const heroSlotSchema = z.object({
  box: boxSchema,
  subject: z.string().min(1).max(60),
  prompt: z.string().min(1).max(400),
  fit: z.enum(['contain', 'cover']),
});

const backgroundSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('color'), color: z.string().min(4).max(24) }),
  z.object({ kind: z.literal('image'), prompt: z.string().min(1).max(400) }),
]);

export const PosterSlotProtocolSchema = z.object({
  version: z.literal(1),
  background: backgroundSchema,
  hero: heroSlotSchema.optional(),
  charts: z.array(chartSlotSchema).max(2),
  texts: z.array(textSlotSchema).max(8),
});

export type PosterSlotProtocolSchemaType = z.infer<typeof PosterSlotProtocolSchema>;
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test -- src/lib/generation/slotProtocol.test.ts`

Expected: PASS for schema cases (normalize tests added in Task 3).

- [ ] **Step 6: Commit**

```bash
git add src/lib/generation/types.ts src/lib/generation/slotProtocolSchema.ts src/lib/generation/slotProtocol.test.ts
git commit -m "feat(generation): add PosterSlotProtocol types and schema"
```

---

### Task 2: Delete draft image + old layer-decomposition code

**Files:**
- Delete: `src/lib/generation/draftImage.ts`
- Delete: `src/lib/generation/designPrompt.ts`
- Delete: `src/lib/generation/layerPlan.ts`
- Delete: `src/lib/generation/layerPlanSchema.ts`
- Modify: `src/lib/generation/prompts.ts` (strip draft/layer prompts — leave creation-plan prompts)
- Modify: `src/lib/generation/runPipeline.ts` (temporary stub so `tsc` still has a pipeline; full wire in Task 6)
- Modify: `src/lib/generation/fallbackLayout.ts`, `pageAssets.ts`, `pageComposer.ts` (temporary type fixes so the tree compiles after deletes)

> Note: After Task 1, many files still import `PageLayerPlan`. This task removes draft modules and lands a **compile-green** intermediate: fallback/assets/composer accept `PosterSlotProtocol` with minimal adapters, pipeline calls fallback-only until Task 3–6 finish. Prefer finishing Tasks 2–6 in one working session so the intermediate is short-lived.

- [ ] **Step 1: Delete the four draft/layer files**

```bash
rm src/lib/generation/draftImage.ts \
   src/lib/generation/designPrompt.ts \
   src/lib/generation/layerPlan.ts \
   src/lib/generation/layerPlanSchema.ts
```

- [ ] **Step 2: Strip draft prompts from `prompts.ts`**

Delete entirely:
- `DESIGNER_SYSTEM_PROMPT`
- `buildDesignPromptUserPrompt`
- `buildLayerPlanSystemPrompt`
- `buildLayerPlanUserPrompt`

Keep creation-plan prompt helpers unchanged.

Add placeholders for slot prompts (filled in Task 3):

```ts
export function buildSlotProtocolSystemPrompt(): string {
  return 'PLACEHOLDER'; // replaced in Task 3
}

export function buildSlotProtocolUserPrompt(page: CreationPagePlan, input: GenerateInput): string {
  return JSON.stringify({ page: page.page, data: page.data, prompt: page.prompt });
}
```

Remove unused imports (`CANVAS_FONT_PROMPT_OPTIONS`, `styleOptions`) if nothing else in the file needs them after deletion — re-add in Task 3 when writing the real system prompt.

- [ ] **Step 3: Rewrite `fallbackLayout.ts` to return `PosterSlotProtocol`**

```ts
import type { CreationPagePlan, PosterSlotProtocol, TextSlot, ChartSlot } from './types';
import { DEFAULT_PROJECT_ACCENT } from '../projectCatalog';
import {
  isChartDataItem,
  isScalarData,
  pageDataToChartData,
  scalarDataToDisplay,
} from './pageDataUtils';

export function buildFallbackSlotProtocol(page: CreationPagePlan): PosterSlotProtocol {
  const texts: TextSlot[] = [];
  const charts: ChartSlot[] = [];

  if (page.headline) {
    texts.push({
      role: 'headline',
      content: page.headline,
      box: { x: 0.07, y: 0.05, width: 0.86, height: 0.12 },
      style: {
        align: 'left',
        color: '#182231',
        fontFamily: 'Inter',
        fontSize: 48,
        fontWeight: 800,
      },
    });
  }

  if (page.subheadline) {
    texts.push({
      role: 'subheadline',
      content: page.subheadline,
      box: { x: 0.07, y: 0.18, width: 0.7, height: 0.07 },
      style: {
        align: 'left',
        color: '#4b5565',
        fontFamily: 'Inter',
        fontSize: 22,
        fontWeight: 500,
      },
    });
  }

  page.data.filter(isScalarData).slice(0, 3).forEach((item, index) => {
    const display = scalarDataToDisplay(item);
    const x = 0.07 + index * 0.3;
    texts.push(
      {
        role: 'stat',
        content: display.value,
        box: { x, y: 0.27, width: 0.26, height: 0.08 },
        style: {
          align: 'left',
          color: index === 0 ? DEFAULT_PROJECT_ACCENT : '#182231',
          fontFamily: 'Inter',
          fontSize: 42,
          fontWeight: 800,
        },
      },
      {
        role: 'caption',
        content: display.label,
        box: { x, y: 0.35, width: 0.26, height: 0.035 },
        style: {
          align: 'left',
          color: '#667085',
          fontFamily: 'Inter',
          fontSize: 12,
          fontWeight: 600,
        },
      },
    );
  });

  const chartIndex = page.data.findIndex(isChartDataItem);
  if (chartIndex >= 0) {
    const chartData = pageDataToChartData(
      page.data[chartIndex] as Parameters<typeof pageDataToChartData>[0],
    );
    charts.push({
      chartType: 'bar',
      title: page.headline ?? 'Key metrics',
      seriesLabel: chartData.series[0]?.name ?? 'Value',
      dataIndex: chartIndex,
      box: { x: 0.07, y: 0.42, width: 0.86, height: 0.42 },
    });
  }

  if (page.coreMessage) {
    texts.push({
      role: 'caption',
      content: page.coreMessage,
      box: { x: 0.07, y: 0.88, width: 0.86, height: 0.06 },
      style: {
        align: 'left',
        color: '#344054',
        fontFamily: 'Inter',
        fontSize: 12,
        fontWeight: 600,
      },
    });
  }

  return {
    version: 1,
    background: { kind: 'color', color: '#fffaf2' },
    texts: texts.slice(0, 8),
    charts: charts.slice(0, 2),
  };
}

/** @deprecated use buildFallbackSlotProtocol */
export const buildFallbackLayerPlan = buildFallbackSlotProtocol;
```

- [ ] **Step 4: Update `pageAssets.ts` to `PageSlotAssets`**

Replace `generatePageAssets` body to only generate background + optional hero (no per-layer image/vector loop). Signature:

```ts
export async function generatePageAssets(
  protocol: PosterSlotProtocol,
  plan: CreationPlan,
  input: GenerateInput,
): Promise<PageSlotAssets>
```

Hero generation when `protocol.hero` is set; `heroSrc` null otherwise. Background logic same as today for color vs image vs uploaded `input.backgroundImage`. Append negative-space hint from text/chart/hero boxes to the bg prompt:

```ts
function negativeSpaceHint(protocol: PosterSlotProtocol): string {
  const regions = [
    ...protocol.texts.map((t) => t.box),
    ...protocol.charts.map((c) => c.box),
    ...(protocol.hero ? [protocol.hero.box] : []),
  ]
    .map(
      (b) =>
        `keep clean empty space for UI at ~(${Math.round(b.x * 100)}%,${Math.round(b.y * 100)}%) size ${Math.round(b.width * 100)}%×${Math.round(b.height * 100)}%`,
    )
    .join('; ');
  return regions
    ? `Do not paint text, numbers, charts, or logos. Reserve readable negative space: ${regions}.`
    : 'Do not paint text, numbers, charts, or logos. Leave clean negative space for typography.';
}
```

- [ ] **Step 5: Update `pageComposer.ts` `composePageSlide`**

Change signature to take `PosterSlotProtocol` + `PageSlotAssets`. Build elements from `protocol.texts`, `protocol.charts`, and optional `protocol.hero` (use `assets.heroSrc`). Drop `image`/`vector` layer branches. Keep `toFrame`, font size rules (adapt `TextLayer['role']` → `TextSlot['role']`), chart resolve helpers.

- [ ] **Step 6: Stub `runPipeline.ts` without draft**

Remove `generatePageDraft`, `saveDraftDebugImage`, `analyzePageLayers` imports/usage.

Temporary page loop:

```ts
const { generateSlotProtocol } = await import('./slotProtocol'); // added Task 3
// Until Task 3 exists, call buildFallbackSlotProtocol(page) only.
```

For this task only, use:

```ts
import { buildFallbackSlotProtocol } from './fallbackLayout';

const protocol = buildFallbackSlotProtocol(page);
const assets = await generatePageAssets(protocol, plan, input);
const { slide, warnings: composeWarnings } = composePageSlide(
  page,
  protocol,
  assets,
  plan,
  input,
  datasets,
  index,
);
```

Update file header comment to describe slot protocol flow.

- [ ] **Step 7: Verify TypeScript build**

Run: `npx tsc -b --pretty false`

Expected: no errors referencing deleted modules.

- [ ] **Step 8: Commit**

```bash
git add -A src/lib/generation
git commit -m "refactor(generation): remove draft image path; switch types to slots"
```

---

### Task 3: Slot protocol LLM + normalize/validate

**Files:**
- Create: `src/lib/generation/slotProtocol.ts`
- Modify: `src/lib/generation/prompts.ts`
- Modify: `src/lib/generation/slotProtocol.test.ts`
- Modify: `src/lib/generation/fallbackLayout.test.ts` (create)

- [ ] **Step 1: Write failing normalize tests**

Append to `slotProtocol.test.ts`:

```ts
import { normalizeSlotProtocol } from './slotProtocol';
import type { CreationPagePlan, PosterSlotProtocol } from './types';

const page: CreationPagePlan = {
  page: 1,
  prompt: 'theme',
  headline: 'Revenue',
  subheadline: 'Q1',
  data: [{ xAxis: ['A', 'B'], series: [[1, 2]] }],
};

describe('normalizeSlotProtocol', () => {
  it('clips boxes into canvas and drops invalid chart dataIndex', () => {
    const raw: PosterSlotProtocol = {
      version: 1,
      background: { kind: 'color', color: '#fff' },
      texts: [
        {
          role: 'headline',
          content: 'Revenue',
          box: { x: 0.9, y: 0.9, width: 0.3, height: 0.3 },
          style: {
            align: 'left',
            color: '#000',
            fontFamily: 'Inter',
            fontSize: 48,
            fontWeight: 800,
          },
        },
      ],
      charts: [
        {
          box: { x: 0.1, y: 0.4, width: 0.8, height: 0.4 },
          chartType: 'bar',
          dataIndex: 99,
          title: 'Bad',
        },
      ],
    };
    const normalized = normalizeSlotProtocol(raw, page);
    expect(normalized.charts).toHaveLength(0);
    const box = normalized.texts[0]?.box;
    expect(box).toBeTruthy();
    expect((box!.x + box!.width) <= 1 + 1e-9).toBe(true);
    expect((box!.y + box!.height) <= 1 + 1e-9).toBe(true);
  });

  it('forces dirty background image prompts to color', () => {
    const raw: PosterSlotProtocol = {
      version: 1,
      background: { kind: 'image', prompt: 'blurred skyline with big text and charts' },
      texts: [],
      charts: [],
    };
    const normalized = normalizeSlotProtocol(raw, page);
    expect(normalized.background.kind).toBe('color');
  });

  it('caps texts at 8 and charts at 2', () => {
    const texts = Array.from({ length: 10 }, (_, i) => ({
      role: 'body' as const,
      content: `Line ${i}`,
      box: { x: 0.1, y: 0.05 + i * 0.08, width: 0.8, height: 0.06 },
      style: {
        align: 'left' as const,
        color: '#000',
        fontFamily: 'Inter',
        fontSize: 16,
        fontWeight: 400,
      },
    }));
    const charts = [0, 1, 2].map((i) => ({
      box: { x: 0.1, y: 0.2, width: 0.3, height: 0.3 },
      chartType: 'bar' as const,
      dataIndex: 0,
      title: `C${i}`,
    }));
    const normalized = normalizeSlotProtocol(
      { version: 1, background: { kind: 'color', color: '#fff' }, texts, charts },
      page,
    );
    expect(normalized.texts.length).toBeLessThanOrEqual(8);
    expect(normalized.charts.length).toBeLessThanOrEqual(2);
  });
});
```

Create `fallbackLayout.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildFallbackSlotProtocol } from './fallbackLayout';

describe('buildFallbackSlotProtocol', () => {
  it('emits version 1 protocol with color background', () => {
    const protocol = buildFallbackSlotProtocol({
      page: 1,
      prompt: 'demo',
      headline: 'Title',
      data: [],
    });
    expect(protocol.version).toBe(1);
    expect(protocol.background.kind).toBe('color');
    expect(protocol.texts.some((t) => t.role === 'headline')).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/lib/generation/slotProtocol.test.ts src/lib/generation/fallbackLayout.test.ts`

Expected: FAIL — `normalizeSlotProtocol` missing.

- [ ] **Step 3: Implement `slotProtocol.ts`**

Mirror former `layerPlan.ts` patterns (`generateObject`, gateway helpers, `repairOverlongStrings`), but **no image message**:

```ts
export function normalizeSlotProtocol(
  protocol: PosterSlotProtocol,
  page: CreationPagePlan,
): PosterSlotProtocol { /* clip boxes, drop bad charts, sanitize bg, caps */ }

export async function generateSlotProtocol(
  page: CreationPagePlan,
  input: GenerateInput,
): Promise<{ protocol: PosterSlotProtocol; usedFallback: boolean }> {
  if (!hasGatewayCredentials()) {
    return { protocol: buildFallbackSlotProtocol(page), usedFallback: true };
  }
  // generateObject with PosterSlotProtocolSchema
  // on failure → fallback
}
```

Dirty bg detection: case-insensitive match on `/text|number|chart|logo|typography|headline/i` in image prompts → `{ kind: 'color', color: '#fffaf2' }`.

Text vs chart overlap: if a text box center lies inside chart box inset by 8%, drop that text slot (or shrink — prefer drop for simplicity).

- [ ] **Step 4: Write real slot prompts in `prompts.ts`**

```ts
export function buildSlotProtocolSystemPrompt(): string {
  return [
    'You are a senior production designer creating an editable poster slot protocol.',
    'Return JSON PosterSlotProtocol only (version: 1).',
    'Slots: background, optional hero (0..1), charts (0..2), texts (0..8).',
    'Do NOT invent copy: every texts[].content must be taken from the provided page fields/data.',
    'Do NOT request decorative vector/image layers — decorations belong in the background image prompt.',
    'background.kind=color for flat/near-solid; kind=image prompt must describe atmosphere only (no text/charts/logos).',
    'hero (optional): isolated subject prompt, transparent cutout, no text.',
    'charts[].dataIndex points at 2D/3D blocks in page.data only.',
    'Every box is normalized 0..1 and must stay fully on-canvas.',
    `fontFamily must be one of: ${CANVAS_FONT_PROMPT_OPTIONS}.`,
    'Typography scale: headline 40-56, subheadline 18-28, stat 34-60, body 14-18, caption 10-14.',
  ].join('\n');
}

export function buildSlotProtocolUserPrompt(page: CreationPagePlan, input: GenerateInput): string {
  return JSON.stringify(
    {
      page: page.page,
      pageName: page.name ?? null,
      headline: page.headline ?? null,
      subheadline: page.subheadline ?? null,
      coreMessage: page.coreMessage ?? null,
      data: page.data,
      prompt: page.prompt,
      languageLabel: input.languageLabel,
      aspectRatio: input.aspectRatio,
      hasUploadedBackground: Boolean(input.backgroundImage),
    },
    null,
    2,
  );
}
```

Re-import `CANVAS_FONT_PROMPT_OPTIONS` from `../fonts`.

- [ ] **Step 5: Run tests — expect PASS**

Run: `npm test -- src/lib/generation/slotProtocol.test.ts src/lib/generation/fallbackLayout.test.ts`

- [ ] **Step 6: Commit**

```bash
git add src/lib/generation/slotProtocol.ts src/lib/generation/prompts.ts src/lib/generation/slotProtocol.test.ts src/lib/generation/fallbackLayout.test.ts
git commit -m "feat(generation): generate and normalize PosterSlotProtocol"
```

---

### Task 4: Compose + asset tests

**Files:**
- Create: `src/lib/generation/pageComposer.test.ts`
- Modify: `src/lib/generation/pageComposer.ts` (fix if Task 2 left edges)
- Modify: `src/lib/generation/pageAssets.ts` (confirm hero/bg only)

- [ ] **Step 1: Write failing compose test**

```ts
import { describe, expect, it } from 'vitest';
import { composePageSlide } from './pageComposer';
import type { CreationPlan, CreationPagePlan, PosterSlotProtocol, PageSlotAssets } from './types';

const page: CreationPagePlan = {
  page: 1,
  prompt: 'theme',
  headline: 'Revenue',
  name: 'Page 1',
  data: [{ xAxis: ['A', 'B'], series: [[10, 20]] }],
};

const plan: CreationPlan = {
  projectName: 'Test',
  projectType: 'poster',
  pages: [page],
};

const protocol: PosterSlotProtocol = {
  version: 1,
  background: { kind: 'color', color: '#fffaf2' },
  hero: {
    box: { x: 0.6, y: 0.25, width: 0.3, height: 0.4 },
    subject: 'rocket',
    prompt: 'rocket isolated',
    fit: 'contain',
  },
  texts: [
    {
      role: 'headline',
      content: 'Revenue',
      box: { x: 0.08, y: 0.06, width: 0.5, height: 0.12 },
      style: {
        align: 'left',
        color: '#111',
        fontFamily: 'Inter',
        fontSize: 48,
        fontWeight: 800,
      },
    },
  ],
  charts: [
    {
      box: { x: 0.08, y: 0.4, width: 0.5, height: 0.4 },
      chartType: 'bar',
      dataIndex: 0,
      title: 'Revenue',
      seriesLabel: 'USD',
    },
  ],
};

const assets: PageSlotAssets = {
  backgroundSrc: null,
  heroSrc: 'data:image/png;base64,aaa',
};

describe('composePageSlide slots', () => {
  it('emits text, chart, and hero image elements only', () => {
    const { slide, warnings } = composePageSlide(
      page,
      protocol,
      assets,
      plan,
      {
        prompt: 'x',
        files: [],
        aspectRatio: '4:5',
        languageId: 'en',
        languageLabel: 'English',
        pageCount: 1,
      },
      [],
      0,
    );
    expect(warnings).toEqual([]);
    expect(slide.background.kind).toBe('color');
    const kinds = slide.elements.map((el) => el.kind);
    expect(kinds.filter((k) => k === 'text')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'chart')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'image')).toHaveLength(1);
    expect(slide.elements).toHaveLength(3);
  });
});
```

Adjust `GenerateInput` fields to match the real type exactly if the test fails on excess/missing keys.

- [ ] **Step 2: Run test — expect FAIL or fix compose until PASS**

Run: `npm test -- src/lib/generation/pageComposer.test.ts`

- [ ] **Step 3: Ensure hero uses `fit` from protocol**

In compose hero branch: `fit: protocol.hero.fit` (not hard-coded cover).

- [ ] **Step 4: Commit**

```bash
git add src/lib/generation/pageComposer.ts src/lib/generation/pageComposer.test.ts src/lib/generation/pageAssets.ts
git commit -m "feat(generation): compose canvas slides from slot protocol"
```

---

### Task 5: Wire `runPipeline` to slot protocol

**Files:**
- Modify: `src/lib/generation/runPipeline.ts`

- [ ] **Step 1: Replace per-page body**

```ts
const { protocol, usedFallback } = await generateSlotProtocol(page, input);
if (usedFallback) {
  pageWarnings.push(`Page ${index + 1}: slot protocol fell back to the default layout.`);
}

const assets = await generatePageAssets(protocol, plan, input);
if (protocol.hero && !assets.heroSrc) {
  pageWarnings.push(`Page ${index + 1}: hero generation failed; hero omitted.`);
}
if (protocol.background.kind === 'image' && !assets.backgroundSrc && !input.backgroundImage) {
  pageWarnings.push(`Page ${index + 1}: background image failed; using solid color fallback in compose.`);
}

const { slide, warnings: composeWarnings } = composePageSlide(
  page,
  protocol,
  assets,
  plan,
  input,
  datasets,
  index,
);
```

Ensure compose already falls back to color/gradient when `backgroundSrc` is null (existing behavior).

- [ ] **Step 2: Update pipeline comment**

```ts
/**
 * Creation flow:
 * 1. Plan every page's data and theme in one LLM call.
 * 2. Per page (parallel):
 *    2.1 generate PosterSlotProtocol (no draft image);
 *    2.2 materialize background + optional hero;
 *    2.3 compose canvas slide (text/chart from plan data).
 */
```

- [ ] **Step 3: Confirm no remaining imports of deleted modules**

Run: `rg "draftImage|designPrompt|analyzePageLayers|PageLayerPlan|generatePageDraft|DESIGNER_SYSTEM" src`

Expected: no matches (except maybe comments in this plan/spec under `docs/`).

- [ ] **Step 4: Run full unit tests + tsc**

```bash
npm test
npx tsc -b --pretty false
```

Expected: all pass / clean compile.

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/runPipeline.ts
git commit -m "feat(generation): run pipeline on slot protocol without drafts"
```

---

### Task 6: Cleanup aliases + docs touch-up

**Files:**
- Modify: `src/lib/generation/fallbackLayout.ts` — remove `buildFallbackLayerPlan` alias
- Modify: `docs/superpowers/specs/2026-07-19-editable-poster-slots-design.md` — set Status to `Implemented` only after code lands; during plan execution leave as Approved until done
- Grep whole repo for stale names

- [ ] **Step 1: Remove deprecated alias `buildFallbackLayerPlan`**

- [ ] **Step 2: Final grep**

```bash
rg "PageLayerPlan|ImageLayer|VectorLayer|layerPlanSchema|draftImage|designPrompt|buildLayerPlan|DESIGNER_SYSTEM|generated-drafts" .
```

Expected: only hits in `docs/superpowers/**` historical mentions (or update those docs if they claim the old path is current).

- [ ] **Step 3: Manual smoke (dev)**

```bash
npm run dev:vercel
```

Create a poster from Create flow; confirm:
- Editable text / chart / background / hero (if generated)
- No `tmp/generated-drafts` writes
- Warnings mention “slot protocol” not “draft image”

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore(generation): drop legacy layer-plan aliases after slot migration"
```

---

## Spec coverage checklist

| Spec requirement | Task |
| --- | --- |
| Protocol-first slots (text/chart/hero/bg) | 1, 3, 5 |
| Decorations baked into bg | 3 prompts, 4 assets |
| No OCR / draft as structure source | 2 delete, 3 no-image generate |
| Delete draft + old layer decomp | 2 |
| No HTML DSL reintroduction | 2 note + prompts |
| Fallback skeleton | 2/3 fallback |
| Materialize bg/hero; text/chart local | 4 |
| Compose to canvas | 4 |
| Pipeline wire + warnings | 5 |
| Prompt negative-space (MVP conditioning) | 2/4 `negativeSpaceHint` |
| Per-slot regenerate UI | Out of scope (follow-up) |
| Style reference image | Out of scope (follow-up) |

## Out of scope (do not implement in this plan)

- Style-reference image / critic loop
- Mask / I2I background conditioning
- SAM hero cutout
- AI “regenerate background only” UI
- Template-skeleton alternate mode
