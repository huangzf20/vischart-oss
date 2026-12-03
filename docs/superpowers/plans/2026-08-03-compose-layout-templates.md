# Compose Layout Templates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace per-page LLM layout generation in compose with a database-backed layout template library, rule-based template selection, and AI content fill mapped into the existing canvas model.

**Architecture:** `CreationPlan` (unchanged) → per page: rule matcher picks the closest `layout_templates` row (chart count hard match, aspect ratio nearest, scalar count nearest) → LLM fills only `dynamic` components under per-component constraints → dynamic image/background prompts are materialized → template + fill + assets are mapped to a `CanvasSlide`. When no template matches, the LLM emits an ephemeral `LayoutTemplate` under the same Zod schema; if that fails, a built-in default template is used.

**Tech Stack:** TypeScript, Zod 3, Vercel AI SDK (`generateObject`), Supabase (service role), Vitest.

**Spec:** `docs/superpowers/specs/2026-08-03-compose-layout-templates-design.md`

---

## File Structure

**Create:**
- `src/lib/generation/layoutTemplateSchema.ts` — Zod schema + inferred types + capability derivation
- `src/lib/generation/layoutTemplateSchema.test.ts`
- `supabase/migrations/202608030001_add_layout_templates.sql` — table, indexes, RLS
- `src/lib/generation/layoutTemplateCatalog.ts` — Supabase fetch + row → template validation
- `src/lib/generation/layoutTemplateCatalog.test.ts`
- `src/lib/generation/selectLayoutTemplate.ts` — matcher
- `src/lib/generation/selectLayoutTemplate.test.ts`
- `src/lib/generation/layoutContentSchema.ts` — fill payload Zod schema + types
- `src/lib/generation/layoutPrompts.ts` — system/user prompts for fill + AI layout generation
- `src/lib/generation/fillLayoutContent.ts` — AI fill, normalization, deterministic fallback
- `src/lib/generation/fillLayoutContent.test.ts`
- `src/lib/generation/defaultLayoutTemplate.ts` — built-in last-resort template
- `src/lib/generation/generateLayoutTemplate.ts` — AI layout when matcher misses
- `src/lib/generation/layoutAssets.ts` — materialize dynamic background/image prompts
- `src/lib/generation/layoutAssets.test.ts`
- `src/lib/generation/mapLayoutToCanvas.ts` — filled template → `CanvasSlide`
- `src/lib/generation/mapLayoutToCanvas.test.ts`
- `src/lib/generation/templateSeeds/*.json` — seed template documents
- `src/lib/generation/templateSeeds.test.ts` — every seed validates against the schema
- `scripts/seed-layout-templates.mjs` — upsert seeds via service role
- `server/api/layout-templates.get.ts` — signed-in read-only template listing

**Modify:**
- `src/lib/generation/pageDataUtils.ts` — add `describePageDataNeeds`
- `src/lib/generation/types.ts` — add `description` to `CreationPagePlan`
- `src/lib/generation/creationPlanSchema.ts` — require `description`
- `src/lib/generation/creationPlan.ts` — page description default + exact-N / auto ≤ 6 page counts
- `src/lib/generation/creationPlan.test.ts` (created in Task 2B) — description and page count rules
- `src/lib/generation/runPipeline.ts` — new per-page loop

**Untouched (still used):** `ingest.ts`, `profile.ts`, `imageGen.ts`, `pageAssets.ts` (background prompt builder reused), `pageComposer.ts` (`composeCreationDocument`, `buildProjectFromCreationPlan`), credits workflow.

---

### Task 1: Layout template schema

**Files:**
- Create: `src/lib/generation/layoutTemplateSchema.ts`
- Test: `src/lib/generation/layoutTemplateSchema.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/layoutTemplateSchema.test.ts
import { describe, expect, it } from 'vitest';
import {
  deriveCapabilities,
  safeParseLayoutTemplate,
  type LayoutTemplate,
} from './layoutTemplateSchema';

const validTemplate = {
  id: 'poster-kpi-1chart-4x5',
  version: 1,
  name: 'KPI + Chart',
  projectType: 'poster',
  artboard: { width: 720, height: 900 },
  capabilities: { chartCount: 1, scalarCount: 1 },
  components: [
    {
      id: 'bg',
      type: 'background',
      content: { mode: 'static', value: { kind: 'color', color: '#F5C542' } },
    },
    {
      id: 'title',
      type: 'text',
      frame: { x: 48, y: 40, width: 624, height: 96 },
      role: 'headline',
      fontSize: 48,
      fontWeight: 800,
      align: 'left',
      color: '#111111',
      maxChars: 40,
      content: { mode: 'dynamic', hint: 'Concise page title' },
    },
    {
      id: 'kpi-0',
      type: 'text',
      frame: { x: 48, y: 160, width: 180, height: 64 },
      role: 'stat',
      fontSize: 42,
      fontWeight: 800,
      align: 'left',
      color: '#111111',
      dataBinding: { kind: 'scalar', slot: 0 },
      content: { mode: 'dynamic' },
    },
    {
      id: 'chart-0',
      type: 'chart',
      frame: { x: 48, y: 320, width: 624, height: 480 },
      allowedChartTypes: ['bar', 'line'],
      dataBinding: { kind: 'chart', slot: 0 },
      content: { mode: 'dynamic' },
    },
  ],
};

describe('safeParseLayoutTemplate', () => {
  it('accepts a valid template', () => {
    const parsed = safeParseLayoutTemplate(validTemplate);
    expect(parsed?.id).toBe('poster-kpi-1chart-4x5');
  });

  it('rejects capabilities that disagree with components', () => {
    const parsed = safeParseLayoutTemplate({
      ...validTemplate,
      capabilities: { chartCount: 2, scalarCount: 1 },
    });
    expect(parsed).toBeNull();
  });

  it('rejects duplicate component ids', () => {
    const parsed = safeParseLayoutTemplate({
      ...validTemplate,
      components: [validTemplate.components[0], validTemplate.components[0]],
    });
    expect(parsed).toBeNull();
  });

  it('rejects a chart component without a data binding', () => {
    const { dataBinding: _dropped, ...chartWithoutBinding } = validTemplate.components[3] as Record<
      string,
      unknown
    >;
    const parsed = safeParseLayoutTemplate({
      ...validTemplate,
      components: [...validTemplate.components.slice(0, 3), chartWithoutBinding],
    });
    expect(parsed).toBeNull();
  });

  it('derives capabilities from components', () => {
    const template = safeParseLayoutTemplate(validTemplate) as LayoutTemplate;
    expect(deriveCapabilities(template.components)).toEqual({ chartCount: 1, scalarCount: 1 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/layoutTemplateSchema.test.ts`
Expected: FAIL — `Failed to resolve import "./layoutTemplateSchema"`

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/generation/layoutTemplateSchema.ts
import { z } from 'zod';
import { CHART_KINDS } from '../chartTypes';

/**
 * Layout templates describe fixed geometry plus per-component content rules.
 * Geometry is authored in template artboard pixels; the canvas mapper scales it.
 * Author: Mike
 */

const MAX_DATA_SLOT_INDEX = 11;

const frameSchema = z.object({
  x: z.number().min(0).max(20000),
  y: z.number().min(0).max(20000),
  width: z.number().positive().max(20000),
  height: z.number().positive().max(20000),
});

const idSchema = z.string().min(1).max(64);
const colorSchema = z.string().min(4).max(24);
const hintSchema = z.string().max(400).optional();

const backgroundStaticValueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('color'), color: colorSchema }),
  z.object({ kind: z.literal('gradient'), value: z.string().min(4).max(600) }),
  z.object({ kind: z.literal('image'), src: z.string().min(1).max(2000) }),
]);

const backgroundComponentSchema = z.object({
  id: idSchema,
  type: z.literal('background'),
  zIndex: z.number().int().min(-100).max(100).optional(),
  content: z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('static'), value: backgroundStaticValueSchema }),
    z.object({ mode: z.literal('dynamic'), hint: hintSchema }),
  ]),
});

const textComponentSchema = z.object({
  id: idSchema,
  type: z.literal('text'),
  frame: frameSchema,
  zIndex: z.number().int().min(-100).max(100).optional(),
  role: z.enum(['headline', 'subheadline', 'body', 'stat', 'caption']),
  fontFamily: z.string().min(1).max(80).optional(),
  fontSize: z.number().int().min(8).max(400),
  fontWeight: z.number().int().min(300).max(900),
  align: z.enum(['left', 'center', 'right']),
  color: colorSchema,
  maxChars: z.number().int().min(1).max(400).optional(),
  dataBinding: z
    .object({ kind: z.literal('scalar'), slot: z.number().int().min(0).max(MAX_DATA_SLOT_INDEX) })
    .optional(),
  content: z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('static'), value: z.object({ text: z.string().min(1).max(400) }) }),
    z.object({ mode: z.literal('dynamic'), hint: hintSchema }),
  ]),
});

const chartComponentSchema = z.object({
  id: idSchema,
  type: z.literal('chart'),
  frame: frameSchema,
  zIndex: z.number().int().min(-100).max(100).optional(),
  allowedChartTypes: z.array(z.enum(CHART_KINDS)).min(1),
  dataBinding: z.object({
    kind: z.literal('chart'),
    slot: z.number().int().min(0).max(MAX_DATA_SLOT_INDEX),
  }),
  content: z.discriminatedUnion('mode', [
    z.object({
      mode: z.literal('static'),
      value: z.object({
        chartType: z.enum(CHART_KINDS),
        title: z.string().min(1).max(100).optional(),
        seriesLabel: z.string().min(1).max(40).optional(),
      }),
    }),
    z.object({ mode: z.literal('dynamic'), hint: hintSchema }),
  ]),
});

const imageComponentSchema = z.object({
  id: idSchema,
  type: z.literal('image'),
  frame: frameSchema,
  zIndex: z.number().int().min(-100).max(100).optional(),
  fit: z.enum(['contain', 'cover']).optional(),
  opacity: z.number().min(0).max(1).optional(),
  content: z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('static'), value: z.object({ src: z.string().min(1).max(2000) }) }),
    z.object({ mode: z.literal('dynamic'), hint: hintSchema }),
  ]),
});

/** Schema-only in v1: the canvas mapper skips shape components with a warning. */
const shapeComponentSchema = z.object({
  id: idSchema,
  type: z.literal('shape'),
  frame: frameSchema,
  zIndex: z.number().int().min(-100).max(100).optional(),
  shapeKind: z.string().min(1).max(40),
  fill: colorSchema.optional(),
  stroke: colorSchema.optional(),
  strokeWidth: z.number().min(0).max(200).optional(),
  radius: z.number().min(0).max(2000).optional(),
  opacity: z.number().min(0).max(1).optional(),
  content: z.object({ mode: z.literal('static'), value: z.object({}).passthrough().optional() }),
});

const componentSchema = z.discriminatedUnion('type', [
  backgroundComponentSchema,
  textComponentSchema,
  chartComponentSchema,
  imageComponentSchema,
  shapeComponentSchema,
]);

const baseTemplateSchema = z.object({
  id: idSchema,
  version: z.literal(1),
  name: z.string().min(1).max(120),
  projectType: z.enum(['poster', 'deck']),
  artboard: z.object({
    width: z.number().int().min(100).max(20000),
    height: z.number().int().min(100).max(20000),
  }),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  capabilities: z.object({
    chartCount: z.number().int().min(0).max(8),
    scalarCount: z.number().int().min(0).max(12),
  }),
  components: z.array(componentSchema).min(1).max(40),
});

export type LayoutComponent = z.infer<typeof componentSchema>;
export type LayoutBackgroundComponent = Extract<LayoutComponent, { type: 'background' }>;
export type LayoutTextComponent = Extract<LayoutComponent, { type: 'text' }>;
export type LayoutChartComponent = Extract<LayoutComponent, { type: 'chart' }>;
export type LayoutImageComponent = Extract<LayoutComponent, { type: 'image' }>;

export type LayoutCapabilities = { chartCount: number; scalarCount: number };

export function deriveCapabilities(components: LayoutComponent[]): LayoutCapabilities {
  return {
    chartCount: components.filter((component) => component.type === 'chart').length,
    scalarCount: components.filter(
      (component) => component.type === 'text' && component.dataBinding?.kind === 'scalar',
    ).length,
  };
}

export const LayoutTemplateSchema = baseTemplateSchema.superRefine((template, ctx) => {
  const ids = new Set<string>();
  for (const component of template.components) {
    if (ids.has(component.id)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate component id ${component.id}` });
    }
    ids.add(component.id);
  }

  const backgrounds = template.components.filter((component) => component.type === 'background');
  if (backgrounds.length > 1) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'At most one background component' });
  }

  const derived = deriveCapabilities(template.components);
  if (
    derived.chartCount !== template.capabilities.chartCount ||
    derived.scalarCount !== template.capabilities.scalarCount
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `capabilities ${JSON.stringify(template.capabilities)} disagree with components ${JSON.stringify(derived)}`,
    });
  }
});

export type LayoutTemplate = z.infer<typeof LayoutTemplateSchema>;

/** Parse without throwing; logs once and returns null so a bad row never breaks generation. */
export function safeParseLayoutTemplate(value: unknown): LayoutTemplate | null {
  const result = LayoutTemplateSchema.safeParse(value);
  if (result.success) {
    return result.data;
  }

  console.warn('[layoutTemplate] Rejected invalid template', {
    id: (value as { id?: unknown })?.id ?? null,
    issues: result.error.issues.slice(0, 5),
  });
  return null;
}

export function templateAspectRatio(template: LayoutTemplate): number {
  return template.artboard.width / template.artboard.height;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/layoutTemplateSchema.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/layoutTemplateSchema.ts src/lib/generation/layoutTemplateSchema.test.ts
git commit -m "feat(generation): add layout template schema"
```

---

### Task 2: Page data needs helper

**Files:**
- Modify: `src/lib/generation/pageDataUtils.ts`
- Test: `src/lib/generation/pageDataUtils.test.ts` (create)

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/pageDataUtils.test.ts
import { describe, expect, it } from 'vitest';
import { describePageDataNeeds } from './pageDataUtils';
import type { CreationPagePlan } from './types';

const page: CreationPagePlan = {
  page: 1,
  prompt: 'growth',
  data: [
    { name: 'Revenue', value: 120 },
    { xAxis: ['a', 'b'], series: [[1, 2]] },
    { name: 'Churn', value: '3%' },
    { xAxis: ['a', 'b'], series: [{ name: 'cn', data: [1, 2] }] },
  ],
};

describe('describePageDataNeeds', () => {
  it('counts chart blocks and scalar blocks', () => {
    expect(describePageDataNeeds(page)).toEqual({ chartNeed: 2, scalarNeed: 2 });
  });

  it('returns zeros for an empty page', () => {
    expect(describePageDataNeeds({ page: 1, prompt: '', data: [] })).toEqual({
      chartNeed: 0,
      scalarNeed: 0,
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/pageDataUtils.test.ts`
Expected: FAIL — `describePageDataNeeds is not a function`

- [ ] **Step 3: Write the implementation**

Append to `src/lib/generation/pageDataUtils.ts`:

```ts
import type { CreationPagePlan } from './types';

export type PageDataNeeds = { chartNeed: number; scalarNeed: number };

/** Counts the chart-shaped and scalar-shaped blocks a page needs slots for. */
export function describePageDataNeeds(page: CreationPagePlan): PageDataNeeds {
  return {
    chartNeed: page.data.filter(isChartDataItem).length,
    scalarNeed: page.data.filter(isScalarData).length,
  };
}
```

Merge the `CreationPagePlan` import into the existing `import type { ... } from './types';` line instead of adding a second import statement.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/pageDataUtils.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/pageDataUtils.ts src/lib/generation/pageDataUtils.test.ts
git commit -m "feat(generation): count chart and scalar needs per page"
```

---

### Task 2B: Page description in the creation plan

Every page plan carries prose describing what the page says. The fill step uses it to
write titles and body copy instead of re-deriving them from raw numbers.

**Files:**
- Modify: `src/lib/generation/types.ts:94-106`
- Modify: `src/lib/generation/creationPlanSchema.ts:28-36`
- Modify: `src/lib/generation/creationPlan.ts:19-28`
- Modify: `src/lib/generation/prompts.ts:14-31`
- Test: `src/lib/generation/creationPlan.test.ts` (create)

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/creationPlan.test.ts
import { describe, expect, it } from 'vitest';
import { normalizeCreationPlan } from './creationPlan';
import { CreationPlanSchema } from './creationPlanSchema';
import type { CreationPlan, GenerateInput } from './types';

const baseInput: GenerateInput = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 'auto',
  prompt: 'quarterly growth',
};

describe('creation plan page description', () => {
  it('requires a description on every planned page', () => {
    const result = CreationPlanSchema.safeParse({
      projectName: 'Growth',
      projectType: 'poster',
      pages: [{ page: 1, prompt: 'bold teal', data: [{ name: 'ARR', value: 10 }] }],
    });
    expect(result.success).toBe(false);
  });

  it('keeps the planned description', () => {
    const plan: CreationPlan = {
      projectName: 'Growth',
      projectType: 'poster',
      pages: [
        {
          page: 1,
          prompt: 'bold teal',
          description: 'Revenue grew every quarter of FY25, led by enterprise renewals.',
          data: [],
        },
      ],
    };
    expect(normalizeCreationPlan(plan, baseInput).pages[0].description).toBe(
      'Revenue grew every quarter of FY25, led by enterprise renewals.',
    );
  });

  it('falls back to the page prompt when a description is missing', () => {
    const plan = {
      projectName: 'Growth',
      projectType: 'poster',
      pages: [{ page: 1, prompt: 'bold teal', data: [] }],
    } as CreationPlan;
    expect(normalizeCreationPlan(plan, baseInput).pages[0].description).toBe('bold teal');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/creationPlan.test.ts`
Expected: FAIL — `description` does not exist on `CreationPagePlan`

- [ ] **Step 3: Add the field to the type**

In `src/lib/generation/types.ts`, add to `CreationPagePlan` right below `prompt`:

```ts
  /** 2-4 sentences describing what this page says; drives title and body copy. */
  description?: string;
```

- [ ] **Step 4: Require it in the plan schema**

In `src/lib/generation/creationPlanSchema.ts`, add to `pageSchema` right below the `prompt` line:

```ts
  description: z.string().min(1).max(600),
```

- [ ] **Step 5: Default it during normalization**

In `src/lib/generation/creationPlan.ts`, inside `derivePageLabels`, add to the returned object:

```ts
    description: page.description ?? page.prompt,
```

- [ ] **Step 6: Ask the planner for it**

In `src/lib/generation/prompts.ts`, inside `buildCreationPlanSystemPrompt`, add after the `- prompt:` bullet:

```ts
    '- description: 2-4 sentences in the requested output language explaining what this page says (the story behind the data), not how it looks.',
```

and extend the limits line to include `description <=600`:

```ts
    'Strict limits: projectName <=120, page.name <=60, headline <=120, subheadline <=180,',
    'coreMessage <=280, description <=600, data[].name <=48, prompt <=400.',
```

- [ ] **Step 7: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/creationPlan.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 8: Commit**

```bash
git add src/lib/generation/types.ts src/lib/generation/creationPlanSchema.ts src/lib/generation/creationPlan.ts src/lib/generation/prompts.ts src/lib/generation/creationPlan.test.ts
git commit -m "feat(generation): plan a narrative description per page"
```

---

### Task 3: Template matcher

**Files:**
- Create: `src/lib/generation/selectLayoutTemplate.ts`
- Test: `src/lib/generation/selectLayoutTemplate.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/selectLayoutTemplate.test.ts
import { describe, expect, it } from 'vitest';
import { selectLayoutTemplate } from './selectLayoutTemplate';
import type { LayoutTemplate } from './layoutTemplateSchema';

function makeTemplate(
  id: string,
  artboard: { width: number; height: number },
  capabilities: { chartCount: number; scalarCount: number },
): LayoutTemplate {
  return {
    id,
    version: 1,
    name: id,
    projectType: 'poster',
    artboard,
    capabilities,
    components: [
      {
        id: 'bg',
        type: 'background',
        content: { mode: 'static', value: { kind: 'color', color: '#ffffff' } },
      },
    ],
  } as LayoutTemplate;
}

const portraitOneChart = makeTemplate('portrait-1chart', { width: 720, height: 900 }, { chartCount: 1, scalarCount: 3 });
const portraitOneChartFewStats = makeTemplate('portrait-1chart-1stat', { width: 720, height: 900 }, { chartCount: 1, scalarCount: 1 });
const landscapeOneChart = makeTemplate('landscape-1chart', { width: 1600, height: 900 }, { chartCount: 1, scalarCount: 3 });
const portraitTwoCharts = makeTemplate('portrait-2chart', { width: 720, height: 900 }, { chartCount: 2, scalarCount: 0 });

describe('selectLayoutTemplate', () => {
  it('requires an exact chart count match', () => {
    const selected = selectLayoutTemplate({
      templates: [portraitTwoCharts],
      aspectRatio: 720 / 900,
      chartNeed: 1,
      scalarNeed: 0,
    });
    expect(selected).toBeNull();
  });

  it('prefers the nearest aspect ratio', () => {
    const selected = selectLayoutTemplate({
      templates: [landscapeOneChart, portraitOneChart],
      aspectRatio: 720 / 900,
      chartNeed: 1,
      scalarNeed: 3,
    });
    expect(selected?.id).toBe('portrait-1chart');
  });

  it('breaks aspect ties with the nearest scalar count', () => {
    const selected = selectLayoutTemplate({
      templates: [portraitOneChart, portraitOneChartFewStats],
      aspectRatio: 720 / 900,
      chartNeed: 1,
      scalarNeed: 1,
    });
    expect(selected?.id).toBe('portrait-1chart-1stat');
  });

  it('returns null when every candidate is outside the aspect tolerance', () => {
    const selected = selectLayoutTemplate({
      templates: [landscapeOneChart],
      aspectRatio: 720 / 900,
      chartNeed: 1,
      scalarNeed: 3,
    });
    expect(selected).toBeNull();
  });

  it('returns null for an empty candidate list', () => {
    const selected = selectLayoutTemplate({
      templates: [],
      aspectRatio: 1,
      chartNeed: 0,
      scalarNeed: 0,
    });
    expect(selected).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/selectLayoutTemplate.test.ts`
Expected: FAIL — `Failed to resolve import "./selectLayoutTemplate"`

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/generation/selectLayoutTemplate.ts
import { templateAspectRatio, type LayoutTemplate } from './layoutTemplateSchema';

/** Max |ln(templateRatio / targetRatio)| still considered a usable match (~16%). */
export const ASPECT_RATIO_TOLERANCE = 0.15;

export type SelectLayoutTemplateParams = {
  templates: LayoutTemplate[];
  /** Target artboard width / height. */
  aspectRatio: number;
  chartNeed: number;
  scalarNeed: number;
};

function aspectDistance(templateRatio: number, targetRatio: number): number {
  if (templateRatio <= 0 || targetRatio <= 0) {
    return Math.abs(templateRatio - targetRatio);
  }
  return Math.abs(Math.log(templateRatio / targetRatio));
}

/**
 * Rule-based selection: chart count is a hard filter, then nearest aspect ratio,
 * then nearest scalar count, then stable id ordering. Returns null when nothing
 * is close enough so the caller can fall back to an AI-generated layout.
 * Author: Mike
 */
export function selectLayoutTemplate(params: SelectLayoutTemplateParams): LayoutTemplate | null {
  const scored = params.templates
    .filter((template) => template.capabilities.chartCount === params.chartNeed)
    .map((template) => ({
      template,
      aspect: aspectDistance(templateAspectRatio(template), params.aspectRatio),
      scalar: Math.abs(template.capabilities.scalarCount - params.scalarNeed),
    }))
    .filter((candidate) => candidate.aspect <= ASPECT_RATIO_TOLERANCE);

  if (scored.length === 0) {
    return null;
  }

  scored.sort((a, b) => {
    if (a.aspect !== b.aspect) {
      return a.aspect - b.aspect;
    }
    if (a.scalar !== b.scalar) {
      return a.scalar - b.scalar;
    }
    return a.template.id.localeCompare(b.template.id);
  });

  return scored[0].template;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/selectLayoutTemplate.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/selectLayoutTemplate.ts src/lib/generation/selectLayoutTemplate.test.ts
git commit -m "feat(generation): add rule-based layout template matcher"
```

---

### Task 4: Database table

**Files:**
- Create: `supabase/migrations/202608030001_add_layout_templates.sql`

- [ ] **Step 1: Write the migration**

```sql
-- Layout templates for AI compose page generation.
-- Author: Mike

create table if not exists public.layout_templates (
  id text primary key,
  version integer not null default 1,
  name text not null,
  project_type text not null check (project_type in ('poster', 'deck')),
  artboard_width integer not null check (artboard_width > 0),
  artboard_height integer not null check (artboard_height > 0),
  aspect_ratio double precision not null check (aspect_ratio > 0),
  chart_count integer not null check (chart_count >= 0),
  scalar_count integer not null check (scalar_count >= 0),
  tags text[],
  document jsonb not null,
  enabled boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists layout_templates_match_idx
  on public.layout_templates (project_type, enabled, chart_count);

alter table public.layout_templates enable row level security;

-- Deliberately no policies: the anon key cannot reach this table. The generation
-- pipeline and the read endpoint use the service role; admin writes go through
-- the seed script or the Supabase dashboard.
```

- [ ] **Step 2: Apply the migration locally and verify**

Run: `npx supabase db push`
Expected: migration applies without error; `select count(*) from public.layout_templates;` returns `0`.

If the project applies migrations through the Supabase dashboard instead, paste the file contents into the SQL editor and run it there.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/202608030001_add_layout_templates.sql
git commit -m "feat(db): add layout_templates table"
```

---

### Task 5: Template catalog loader

**Files:**
- Create: `src/lib/generation/layoutTemplateCatalog.ts`
- Test: `src/lib/generation/layoutTemplateCatalog.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/layoutTemplateCatalog.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const selectMock = vi.fn();

vi.mock('../../../api/_lib/supabaseAdmin', () => ({
  getSupabaseAdmin: () => ({ from: () => ({ select: selectMock }) }),
}));

import { loadLayoutTemplates, rowToLayoutTemplate } from './layoutTemplateCatalog';

const document = {
  id: 'poster-a',
  version: 1,
  name: 'Poster A',
  projectType: 'poster',
  artboard: { width: 720, height: 900 },
  capabilities: { chartCount: 0, scalarCount: 0 },
  components: [
    {
      id: 'bg',
      type: 'background',
      content: { mode: 'static', value: { kind: 'color', color: '#ffffff' } },
    },
  ],
};

const row = {
  id: 'poster-a',
  project_type: 'poster',
  artboard_width: 720,
  artboard_height: 900,
  chart_count: 0,
  scalar_count: 0,
  document,
};

function mockRows(rows: unknown[], error: unknown = null) {
  selectMock.mockReturnValue({
    eq: () => ({ eq: () => Promise.resolve({ data: rows, error }) }),
  });
}

describe('rowToLayoutTemplate', () => {
  it('returns the parsed document', () => {
    expect(rowToLayoutTemplate(row)?.id).toBe('poster-a');
  });

  it('rejects rows whose columns disagree with the document', () => {
    expect(rowToLayoutTemplate({ ...row, chart_count: 2 })).toBeNull();
  });

  it('rejects rows with an invalid document', () => {
    expect(rowToLayoutTemplate({ ...row, document: { id: 'broken' } })).toBeNull();
  });
});

describe('loadLayoutTemplates', () => {
  beforeEach(() => {
    selectMock.mockReset();
  });

  it('returns validated templates', async () => {
    mockRows([row]);
    const templates = await loadLayoutTemplates({ projectType: 'poster' });
    expect(templates.map((template) => template.id)).toEqual(['poster-a']);
  });

  it('drops invalid rows but keeps valid ones', async () => {
    mockRows([{ ...row, document: { id: 'broken' } }, row]);
    const templates = await loadLayoutTemplates({ projectType: 'poster' });
    expect(templates).toHaveLength(1);
  });

  it('returns an empty list when the query fails', async () => {
    mockRows(null, { message: 'boom' });
    const templates = await loadLayoutTemplates({ projectType: 'poster' });
    expect(templates).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/layoutTemplateCatalog.test.ts`
Expected: FAIL — `Failed to resolve import "./layoutTemplateCatalog"`

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/generation/layoutTemplateCatalog.ts
import { getSupabaseAdmin } from '../../../api/_lib/supabaseAdmin';
import { safeParseLayoutTemplate, type LayoutTemplate } from './layoutTemplateSchema';

const LOG_PREFIX = '[layoutTemplateCatalog]';
const TABLE = 'layout_templates';

export type LoadLayoutTemplatesParams = {
  projectType: 'deck' | 'poster';
};

type LayoutTemplateRow = {
  id?: unknown;
  project_type?: unknown;
  artboard_width?: unknown;
  artboard_height?: unknown;
  chart_count?: unknown;
  scalar_count?: unknown;
  document?: unknown;
};

/**
 * Validate one DB row: the jsonb document must parse AND agree with the
 * denormalized matcher columns, otherwise selection would rank on stale numbers.
 */
export function rowToLayoutTemplate(row: unknown): LayoutTemplate | null {
  const typed = (row ?? {}) as LayoutTemplateRow;
  const template = safeParseLayoutTemplate(typed.document);
  if (!template) {
    return null;
  }

  const mismatches =
    template.id !== typed.id ||
    template.projectType !== typed.project_type ||
    template.artboard.width !== typed.artboard_width ||
    template.artboard.height !== typed.artboard_height ||
    template.capabilities.chartCount !== typed.chart_count ||
    template.capabilities.scalarCount !== typed.scalar_count;

  if (mismatches) {
    console.warn(`${LOG_PREFIX} Row columns disagree with document`, { id: typed.id });
    return null;
  }

  return template;
}

/** Load every enabled template for a project type. Never throws — an empty list
 * makes the pipeline fall back to an AI-generated layout. */
export async function loadLayoutTemplates(
  params: LoadLayoutTemplatesParams,
): Promise<LayoutTemplate[]> {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from(TABLE)
      .select('id, project_type, artboard_width, artboard_height, chart_count, scalar_count, document')
      .eq('enabled', true)
      .eq('project_type', params.projectType);

    if (error || !data) {
      console.error(`${LOG_PREFIX} Failed to load templates`, { error });
      return [];
    }

    return data
      .map((row) => rowToLayoutTemplate(row))
      .filter((template): template is LayoutTemplate => template !== null);
  } catch (error) {
    console.error(`${LOG_PREFIX} Template query threw`, { error });
    return [];
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/layoutTemplateCatalog.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/layoutTemplateCatalog.ts src/lib/generation/layoutTemplateCatalog.test.ts
git commit -m "feat(generation): load layout templates from supabase"
```

---

### Task 6: Content fill schema

**Files:**
- Create: `src/lib/generation/layoutContentSchema.ts`

- [ ] **Step 1: Write the implementation**

No standalone test — Task 7 exercises this schema through `normalizeLayoutFill`.

```ts
// src/lib/generation/layoutContentSchema.ts
import { z } from 'zod';
import { CHART_KINDS } from '../chartTypes';

/**
 * AI fill payload: content only, keyed by template component id.
 * Geometry and styling always come from the template, never from the model.
 * Author: Mike
 */
export const LayoutContentFillSchema = z.object({
  components: z
    .array(
      z.discriminatedUnion('type', [
        z.object({
          id: z.string().min(1).max(64),
          type: z.literal('text'),
          text: z.string().min(1).max(400),
        }),
        z.object({
          id: z.string().min(1).max(64),
          type: z.literal('chart'),
          chartType: z.enum(CHART_KINDS),
          dataIndex: z.number().int().min(0).max(11),
          title: z.string().min(1).max(100).optional(),
          seriesLabel: z.string().min(1).max(40).optional(),
        }),
        z.object({
          id: z.string().min(1).max(64),
          type: z.literal('image'),
          prompt: z.string().min(1).max(600),
        }),
        z.object({
          id: z.string().min(1).max(64),
          type: z.literal('background'),
          prompt: z.string().min(1).max(600),
        }),
      ]),
    )
    .max(40),
});

export type LayoutContentFill = z.infer<typeof LayoutContentFillSchema>;
export type LayoutContentFillEntry = LayoutContentFill['components'][number];

export function fillEntriesById(fill: LayoutContentFill): Map<string, LayoutContentFillEntry> {
  return new Map(fill.components.map((entry) => [entry.id, entry]));
}
```

- [ ] **Step 2: Verify it type-checks**

Run: `npx tsc -b --pretty false`
Expected: no errors for `layoutContentSchema.ts`

- [ ] **Step 3: Commit**

```bash
git add src/lib/generation/layoutContentSchema.ts
git commit -m "feat(generation): add layout content fill schema"
```

---

### Task 7: Fill normalization and deterministic fallback

**Files:**
- Create: `src/lib/generation/fillLayoutContent.ts`
- Test: `src/lib/generation/fillLayoutContent.test.ts`

This task implements the pure functions only. The AI call is added in Task 8 to keep each step small.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/fillLayoutContent.test.ts
import { describe, expect, it } from 'vitest';
import { buildDeterministicFill, normalizeLayoutFill } from './fillLayoutContent';
import type { LayoutTemplate } from './layoutTemplateSchema';
import type { CreationPagePlan } from './types';

const template = {
  id: 'poster-a',
  version: 1,
  name: 'Poster A',
  projectType: 'poster',
  artboard: { width: 720, height: 900 },
  capabilities: { chartCount: 1, scalarCount: 1 },
  components: [
    {
      id: 'bg',
      type: 'background',
      content: { mode: 'dynamic', hint: 'moody teal atmosphere' },
    },
    {
      id: 'title',
      type: 'text',
      frame: { x: 48, y: 40, width: 624, height: 96 },
      role: 'headline',
      fontSize: 48,
      fontWeight: 800,
      align: 'left',
      color: '#ffffff',
      maxChars: 10,
      content: { mode: 'dynamic' },
    },
    {
      id: 'kpi-0',
      type: 'text',
      frame: { x: 48, y: 160, width: 180, height: 64 },
      role: 'stat',
      fontSize: 42,
      fontWeight: 800,
      align: 'left',
      color: '#ffffff',
      dataBinding: { kind: 'scalar', slot: 0 },
      content: { mode: 'dynamic' },
    },
    {
      id: 'chart-0',
      type: 'chart',
      frame: { x: 48, y: 320, width: 624, height: 480 },
      allowedChartTypes: ['bar', 'line'],
      dataBinding: { kind: 'chart', slot: 0 },
      content: { mode: 'dynamic' },
    },
  ],
} as LayoutTemplate;

const page: CreationPagePlan = {
  page: 1,
  prompt: 'growth story',
  description: 'Revenue grew every quarter of FY25, led by enterprise renewals.',
  headline: 'Revenue keeps climbing',
  subheadline: 'FY25',
  data: [
    { name: 'ARR', value: '12M' },
    { xAxis: ['q1', 'q2'], series: [[1, 2]] },
  ],
};

describe('normalizeLayoutFill', () => {
  it('truncates text beyond maxChars', () => {
    const fill = normalizeLayoutFill(
      { components: [{ id: 'title', type: 'text', text: 'A very long headline indeed' }] },
      template,
      page,
    );
    expect(fill.components[0]).toEqual({ id: 'title', type: 'text', text: 'A very lon' });
  });

  it('drops entries for unknown component ids', () => {
    const fill = normalizeLayoutFill(
      { components: [{ id: 'nope', type: 'text', text: 'hi' }] },
      template,
      page,
    );
    expect(fill.components).toEqual([]);
  });

  it('drops entries whose type does not match the component', () => {
    const fill = normalizeLayoutFill(
      { components: [{ id: 'title', type: 'image', prompt: 'photo' }] },
      template,
      page,
    );
    expect(fill.components).toEqual([]);
  });

  it('forces chart type into the allowed list and binds the template slot', () => {
    const fill = normalizeLayoutFill(
      { components: [{ id: 'chart-0', type: 'chart', chartType: 'pie', dataIndex: 0 }] },
      template,
      page,
    );
    expect(fill.components[0]).toMatchObject({ id: 'chart-0', chartType: 'bar', dataIndex: 1 });
  });

  it('drops chart entries when the page has no chart block for the slot', () => {
    const fill = normalizeLayoutFill(
      { components: [{ id: 'chart-0', type: 'chart', chartType: 'bar', dataIndex: 0 }] },
      template,
      { ...page, data: [{ name: 'ARR', value: '12M' }] },
    );
    expect(fill.components).toEqual([]);
  });
});

describe('buildDeterministicFill', () => {
  it('fills headline, scalar and chart slots from the page plan', () => {
    const fill = buildDeterministicFill(template, page);
    expect(fill.components).toEqual([
      { id: 'bg', type: 'background', prompt: 'moody teal atmosphere' },
      { id: 'title', type: 'text', text: 'Revenue ke' },
      { id: 'kpi-0', type: 'text', text: '12M' },
      { id: 'chart-0', type: 'chart', chartType: 'bar', dataIndex: 1, title: 'Revenue keeps climbing' },
    ]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/fillLayoutContent.test.ts`
Expected: FAIL — `Failed to resolve import "./fillLayoutContent"`

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/generation/fillLayoutContent.ts
import { isChartDataItem, isScalarData, scalarDataToDisplay } from './pageDataUtils';
import type { LayoutContentFill, LayoutContentFillEntry } from './layoutContentSchema';
import type { LayoutTemplate, LayoutComponent } from './layoutTemplateSchema';
import type { CreationPagePlan, PageDataItem } from './types';

function isDynamic(component: LayoutComponent): boolean {
  return component.content.mode === 'dynamic';
}

function chartBlockIndexes(data: PageDataItem[]): number[] {
  return data.flatMap((item, index) => (isChartDataItem(item) ? [index] : []));
}

function scalarBlockIndexes(data: PageDataItem[]): number[] {
  return data.flatMap((item, index) => (isScalarData(item) ? [index] : []));
}

function truncate(text: string, maxChars?: number): string {
  const trimmed = text.trim();
  if (!maxChars || trimmed.length <= maxChars) {
    return trimmed;
  }
  return trimmed.slice(0, maxChars).trimEnd();
}

/**
 * Keep only entries that match a dynamic component of the same type, clamp text
 * length, force chart types into the template's allow list, and re-bind chart
 * data to the slot the template declared.
 * Author: Mike
 */
export function normalizeLayoutFill(
  fill: LayoutContentFill,
  template: LayoutTemplate,
  page: CreationPagePlan,
): LayoutContentFill {
  const componentsById = new Map(template.components.map((component) => [component.id, component]));
  const chartIndexes = chartBlockIndexes(page.data);
  const seen = new Set<string>();
  const components: LayoutContentFillEntry[] = [];

  for (const entry of fill.components) {
    const component = componentsById.get(entry.id);
    if (!component || !isDynamic(component) || seen.has(entry.id)) {
      continue;
    }

    if (component.type === 'text' && entry.type === 'text') {
      const text = truncate(entry.text, component.maxChars);
      if (text.length === 0) {
        continue;
      }
      components.push({ id: entry.id, type: 'text', text });
      seen.add(entry.id);
      continue;
    }

    if (component.type === 'chart' && entry.type === 'chart') {
      const dataIndex = chartIndexes[component.dataBinding.slot];
      if (dataIndex === undefined) {
        continue;
      }
      const chartType = component.allowedChartTypes.includes(entry.chartType)
        ? entry.chartType
        : component.allowedChartTypes[0];
      components.push({
        id: entry.id,
        type: 'chart',
        chartType,
        dataIndex,
        title: entry.title,
        seriesLabel: entry.seriesLabel,
      });
      seen.add(entry.id);
      continue;
    }

    if (component.type === 'image' && entry.type === 'image') {
      components.push({ id: entry.id, type: 'image', prompt: entry.prompt.trim() });
      seen.add(entry.id);
      continue;
    }

    if (component.type === 'background' && entry.type === 'background') {
      components.push({ id: entry.id, type: 'background', prompt: entry.prompt.trim() });
      seen.add(entry.id);
    }
  }

  return { components };
}

/** Fill dynamic slots from page plan fields only — used when the AI call fails. */
export function buildDeterministicFill(
  template: LayoutTemplate,
  page: CreationPagePlan,
): LayoutContentFill {
  const chartIndexes = chartBlockIndexes(page.data);
  const scalarIndexes = scalarBlockIndexes(page.data);
  const components: LayoutContentFillEntry[] = [];
  const copyByRole: Record<string, string | undefined> = {
    headline: page.headline,
    subheadline: page.subheadline,
    body: page.description ?? page.coreMessage,
    caption: page.subheadline,
  };

  for (const component of template.components) {
    if (!isDynamic(component)) {
      continue;
    }

    if (component.type === 'background') {
      const prompt = (component.content.mode === 'dynamic' ? component.content.hint : '') || page.prompt;
      if (prompt.trim()) {
        components.push({ id: component.id, type: 'background', prompt: prompt.trim() });
      }
      continue;
    }

    if (component.type === 'text') {
      if (component.dataBinding?.kind === 'scalar') {
        const dataIndex = scalarIndexes[component.dataBinding.slot];
        const block = dataIndex === undefined ? undefined : page.data[dataIndex];
        if (block && isScalarData(block)) {
          const display = scalarDataToDisplay(block);
          const text = truncate(
            component.role === 'caption' ? display.label : display.value,
            component.maxChars,
          );
          if (text) {
            components.push({ id: component.id, type: 'text', text });
          }
        }
        continue;
      }

      const text = truncate(copyByRole[component.role] ?? page.prompt, component.maxChars);
      if (text) {
        components.push({ id: component.id, type: 'text', text });
      }
      continue;
    }

    if (component.type === 'chart') {
      const dataIndex = chartIndexes[component.dataBinding.slot];
      if (dataIndex === undefined) {
        continue;
      }
      components.push({
        id: component.id,
        type: 'chart',
        chartType: component.allowedChartTypes[0],
        dataIndex,
        title: page.headline,
      });
      continue;
    }

    if (component.type === 'image') {
      const prompt = (component.content.mode === 'dynamic' ? component.content.hint : '') || page.prompt;
      if (prompt.trim()) {
        components.push({ id: component.id, type: 'image', prompt: prompt.trim() });
      }
    }
  }

  return { components };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/fillLayoutContent.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/fillLayoutContent.ts src/lib/generation/fillLayoutContent.test.ts
git commit -m "feat(generation): normalize and fall back layout content fill"
```

---

### Task 8: Prompts and the AI fill call

**Files:**
- Create: `src/lib/generation/layoutPrompts.ts`
- Modify: `src/lib/generation/fillLayoutContent.ts`
- Test: `src/lib/generation/fillLayoutContent.test.ts` (extend)

- [ ] **Step 1: Write the prompts module**

```ts
// src/lib/generation/layoutPrompts.ts
import { styleOptions } from '../../data/composerOptions';
import type { LayoutTemplate } from './layoutTemplateSchema';
import type { CreationPagePlan, GenerateInput } from './types';

function styleLabelFor(input: GenerateInput): string | null {
  return styleOptions.find((option) => option.value === input.styleId)?.label ?? input.styleId ?? null;
}

/** Describe only what the model is allowed to decide: content, never geometry. */
function describeDynamicComponents(template: LayoutTemplate) {
  return template.components
    .filter((component) => component.content.mode === 'dynamic')
    .map((component) => {
      const hint = component.content.mode === 'dynamic' ? component.content.hint ?? null : null;
      if (component.type === 'text') {
        return {
          id: component.id,
          type: 'text',
          role: component.role,
          maxChars: component.maxChars ?? null,
          scalarSlot: component.dataBinding?.slot ?? null,
          hint,
        };
      }
      if (component.type === 'chart') {
        return {
          id: component.id,
          type: 'chart',
          allowedChartTypes: component.allowedChartTypes,
          chartSlot: component.dataBinding.slot,
          hint,
        };
      }
      return { id: component.id, type: component.type, hint };
    });
}

export function buildLayoutFillSystemPrompt(): string {
  return [
    'You write the CONTENT for a fixed poster layout. The layout geometry is already decided.',
    'Return JSON only: { "components": [...] }, one entry per dynamic component id you fill.',
    'Never invent or change positions, sizes, fonts, or colors — those fields do not exist in your output.',
    'Only use component ids listed in dynamicComponents. Skip a component by omitting it.',
    'text: respect role, hint and maxChars. Base the copy on page.description and take every number from page.data; invent nothing.',
    'text with a scalarSlot: output the value (or its label for caption roles) of that scalar block.',
    'chart: chartType MUST come from allowedChartTypes; dataIndex MUST point at a 2D/3D block in page.data.',
    'image: return a concrete subject prompt for an illustration or photo. No text inside the image.',
    'background: return a full-bleed atmosphere prompt (lighting, palette, texture). Never an icon, logo or centered subject, and never text.',
    'Write all copy in the requested output language.',
  ].join('\n');
}

export function buildLayoutFillUserPrompt(
  template: LayoutTemplate,
  page: CreationPagePlan,
  input: GenerateInput,
): string {
  return JSON.stringify(
    {
      template: {
        id: template.id,
        name: template.name,
        artboard: template.artboard,
        dynamicComponents: describeDynamicComponents(template),
      },
      page: {
        page: page.page,
        description: page.description ?? page.prompt,
        headline: page.headline ?? null,
        subheadline: page.subheadline ?? null,
        coreMessage: page.coreMessage ?? null,
        themeDirection: page.prompt,
        data: page.data,
      },
      outputLanguage: input.languageLabel,
      style: styleLabelFor(input),
      userPrompt: input.prompt,
    },
    null,
    2,
  );
}

export function buildLayoutTemplateSystemPrompt(): string {
  return [
    'You are a production designer. Return ONE JSON LayoutTemplate (version: 1) for a single page.',
    'All geometry is absolute pixels inside the given artboard; every frame must stay fully on canvas and must not overlap another frame.',
    'projectType must equal the value given in the request; artboard must equal the given artboard exactly.',
    'components: exactly one background, plus text/chart/image components.',
    'capabilities.chartCount MUST equal the number of chart components; capabilities.scalarCount MUST equal the number of text components carrying a scalar dataBinding.',
    'Create exactly chartNeed chart components with dataBinding slots 0..chartNeed-1, and exactly scalarNeed scalar-bound text components with slots 0..scalarNeed-1.',
    'Every component id is unique, lowercase, and kebab-case.',
    'Use content.mode "dynamic" for copy, charts and imagery; use "static" only for the background fill when a solid colour is intended.',
    'Typography for a ~900px tall artboard: headline 48-72, subheadline 24-40, stat 40-72, body 18-32, caption 14-24.',
    'Text colours must contrast the background.',
  ].join('\n');
}

export function buildLayoutTemplateUserPrompt(params: {
  page: CreationPagePlan;
  input: GenerateInput;
  artboard: { width: number; height: number };
  projectType: 'deck' | 'poster';
  chartNeed: number;
  scalarNeed: number;
}): string {
  return JSON.stringify(
    {
      artboard: params.artboard,
      projectType: params.projectType,
      chartNeed: params.chartNeed,
      scalarNeed: params.scalarNeed,
      page: {
        description: params.page.description ?? params.page.prompt,
        headline: params.page.headline ?? null,
        subheadline: params.page.subheadline ?? null,
        themeDirection: params.page.prompt,
        data: params.page.data,
      },
      outputLanguage: params.input.languageLabel,
      aspectRatio: params.input.aspectRatio,
    },
    null,
    2,
  );
}
```

- [ ] **Step 2: Write the failing test for the AI call**

Replace the first import line of `src/lib/generation/fillLayoutContent.test.ts` and add the mock directly under it:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateObjectMock = vi.fn();
vi.mock('ai', () => ({
  generateObject: (...args: unknown[]) => generateObjectMock(...args),
  TypeValidationError: { isInstance: () => false },
}));
```

```ts
// bottom of file
import { fillLayoutContent } from './fillLayoutContent';

const input = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 1 as const,
  prompt: 'growth story',
};

describe('fillLayoutContent', () => {
  beforeEach(() => {
    generateObjectMock.mockReset();
    process.env.AI_GATEWAY_API_KEY = 'test-key';
  });

  it('normalizes the model response', async () => {
    generateObjectMock.mockResolvedValue({
      object: { components: [{ id: 'title', type: 'text', text: 'A very long headline indeed' }] },
    });

    const result = await fillLayoutContent(template, page, input);

    expect(result.usedFallback).toBe(false);
    expect(result.fill.components).toEqual([{ id: 'title', type: 'text', text: 'A very lon' }]);
  });

  it('falls back deterministically when the model call fails', async () => {
    generateObjectMock.mockRejectedValue(new Error('gateway down'));

    const result = await fillLayoutContent(template, page, input);

    expect(result.usedFallback).toBe(true);
    expect(result.fill.components.some((entry) => entry.id === 'kpi-0')).toBe(true);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/fillLayoutContent.test.ts`
Expected: FAIL — `fillLayoutContent is not a function`

- [ ] **Step 4: Add the AI call to `fillLayoutContent.ts`**

Append to `src/lib/generation/fillLayoutContent.ts` (and add the imports at the top of the file):

```ts
import { generateObject } from 'ai';
import {
  formatGatewayError,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
  repairOverlongStrings,
} from './gateway';
import { buildLayoutFillSystemPrompt, buildLayoutFillUserPrompt } from './layoutPrompts';
import { LayoutContentFillSchema } from './layoutContentSchema';
import type { GenerateInput } from './types';
```

Merge the `GenerateInput` import into the existing `import type { CreationPagePlan, PageDataItem } from './types';` line rather than keeping two imports from `./types`.

```ts

const DEFAULT_MODEL = 'anthropic/claude-sonnet-5';
const LOG_PREFIX = '[layoutFill]';
const DEFAULT_LLM_TIMEOUT_MS = 120_000;

export type FillLayoutContentResult = {
  fill: LayoutContentFill;
  usedFallback: boolean;
};

/** Stage: ask the model for content only, then normalize it against the template. */
export async function fillLayoutContent(
  template: LayoutTemplate,
  page: CreationPagePlan,
  input: GenerateInput,
): Promise<FillLayoutContentResult> {
  if (!hasGatewayCredentials()) {
    return { fill: buildDeterministicFill(template, page), usedFallback: true };
  }

  const model = process.env.LAYOUT_FILL_MODEL ?? process.env.GENERATION_MODEL ?? DEFAULT_MODEL;
  const system = buildLayoutFillSystemPrompt();
  const prompt = buildLayoutFillUserPrompt(template, page, input);
  const temperature = 0.3;

  logAiCallInput(LOG_PREFIX, 'layout fill', {
    model,
    schema: 'LayoutContentFillSchema',
    system,
    prompt,
    temperature,
  });

  try {
    const result = await generateObject({
      model,
      schema: LayoutContentFillSchema,
      system,
      prompt,
      temperature,
      abortSignal: AbortSignal.timeout(Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_TIMEOUT_MS)),
      experimental_repairText: repairOverlongStrings,
    });

    logAiCallOutput(LOG_PREFIX, 'layout fill', result);

    return { fill: normalizeLayoutFill(result.object, template, page), usedFallback: false };
  } catch (error) {
    console.error(`${LOG_PREFIX} Fill failed, using deterministic content`, {
      model,
      templateId: template.id,
      error: formatGatewayError(error),
    });
    return { fill: buildDeterministicFill(template, page), usedFallback: true };
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/fillLayoutContent.test.ts`
Expected: PASS (8 tests)

- [ ] **Step 6: Commit**

```bash
git add src/lib/generation/layoutPrompts.ts src/lib/generation/fillLayoutContent.ts src/lib/generation/fillLayoutContent.test.ts
git commit -m "feat(generation): fill layout content with the model"
```

---

### Task 9: Default template and AI layout fallback

**Files:**
- Create: `src/lib/generation/defaultLayoutTemplate.ts`
- Create: `src/lib/generation/generateLayoutTemplate.ts`
- Test: `src/lib/generation/defaultLayoutTemplate.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/defaultLayoutTemplate.test.ts
import { describe, expect, it } from 'vitest';
import { buildDefaultLayoutTemplate } from './defaultLayoutTemplate';
import { LayoutTemplateSchema } from './layoutTemplateSchema';

describe('buildDefaultLayoutTemplate', () => {
  it('produces a schema-valid template with the requested capabilities', () => {
    const template = buildDefaultLayoutTemplate({
      artboard: { width: 720, height: 900 },
      projectType: 'poster',
      chartNeed: 1,
      scalarNeed: 2,
    });

    expect(LayoutTemplateSchema.safeParse(template).success).toBe(true);
    expect(template.capabilities).toEqual({ chartCount: 1, scalarCount: 2 });
  });

  it('caps charts at one and stats at three', () => {
    const template = buildDefaultLayoutTemplate({
      artboard: { width: 1600, height: 900 },
      projectType: 'deck',
      chartNeed: 4,
      scalarNeed: 9,
    });

    expect(LayoutTemplateSchema.safeParse(template).success).toBe(true);
    expect(template.capabilities).toEqual({ chartCount: 1, scalarCount: 3 });
  });

  it('works with no data at all', () => {
    const template = buildDefaultLayoutTemplate({
      artboard: { width: 720, height: 900 },
      projectType: 'poster',
      chartNeed: 0,
      scalarNeed: 0,
    });

    expect(LayoutTemplateSchema.safeParse(template).success).toBe(true);
    expect(template.components.some((component) => component.type === 'chart')).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/defaultLayoutTemplate.test.ts`
Expected: FAIL — `Failed to resolve import "./defaultLayoutTemplate"`

- [ ] **Step 3: Write `defaultLayoutTemplate.ts`**

```ts
// src/lib/generation/defaultLayoutTemplate.ts
import type { LayoutComponent, LayoutTemplate } from './layoutTemplateSchema';

export type BuildDefaultLayoutTemplateParams = {
  artboard: { width: number; height: number };
  projectType: 'deck' | 'poster';
  chartNeed: number;
  scalarNeed: number;
};

const MAX_DEFAULT_CHARTS = 1;
const MAX_DEFAULT_STATS = 3;

/**
 * Last-resort layout used when the catalog misses and the model cannot produce a
 * valid template. Deterministic, always schema-valid.
 * Author: Mike
 */
export function buildDefaultLayoutTemplate(
  params: BuildDefaultLayoutTemplateParams,
): LayoutTemplate {
  const { width, height } = params.artboard;
  const margin = Math.round(width * 0.07);
  const contentWidth = width - margin * 2;
  const chartCount = Math.min(params.chartNeed, MAX_DEFAULT_CHARTS);
  const scalarCount = Math.min(params.scalarNeed, MAX_DEFAULT_STATS);

  const components: LayoutComponent[] = [
    {
      id: 'bg',
      type: 'background',
      content: { mode: 'dynamic', hint: 'Full-bleed atmospheric backdrop matching the page theme' },
    },
    {
      id: 'headline',
      type: 'text',
      frame: { x: margin, y: Math.round(height * 0.05), width: contentWidth, height: Math.round(height * 0.12) },
      role: 'headline',
      fontSize: Math.round(height * 0.055),
      fontWeight: 800,
      align: 'left',
      color: '#ffffff',
      maxChars: 60,
      content: { mode: 'dynamic' },
    },
    {
      id: 'subheadline',
      type: 'text',
      frame: { x: margin, y: Math.round(height * 0.18), width: Math.round(contentWidth * 0.8), height: Math.round(height * 0.07) },
      role: 'subheadline',
      fontSize: Math.round(height * 0.026),
      fontWeight: 500,
      align: 'left',
      color: '#e8f1ff',
      maxChars: 120,
      content: { mode: 'dynamic' },
    },
  ];

  const statWidth = Math.round(contentWidth / MAX_DEFAULT_STATS);
  for (let slot = 0; slot < scalarCount; slot += 1) {
    components.push({
      id: `stat-${slot}`,
      type: 'text',
      frame: {
        x: margin + slot * statWidth,
        y: Math.round(height * 0.27),
        width: statWidth - Math.round(width * 0.02),
        height: Math.round(height * 0.08),
      },
      role: 'stat',
      fontSize: Math.round(height * 0.047),
      fontWeight: 800,
      align: 'left',
      color: '#ffffff',
      dataBinding: { kind: 'scalar', slot },
      content: { mode: 'dynamic' },
    });
  }

  for (let slot = 0; slot < chartCount; slot += 1) {
    components.push({
      id: `chart-${slot}`,
      type: 'chart',
      frame: {
        x: margin,
        y: Math.round(height * 0.4),
        width: contentWidth,
        height: Math.round(height * 0.5),
      },
      allowedChartTypes: ['bar', 'line', 'area'],
      dataBinding: { kind: 'chart', slot },
      content: { mode: 'dynamic' },
    });
  }

  return {
    id: 'builtin-default',
    version: 1,
    name: 'Built-in default',
    projectType: params.projectType,
    artboard: { width, height },
    capabilities: { chartCount, scalarCount },
    components,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/defaultLayoutTemplate.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Write `generateLayoutTemplate.ts`**

```ts
// src/lib/generation/generateLayoutTemplate.ts
import { generateObject } from 'ai';
import { buildDefaultLayoutTemplate } from './defaultLayoutTemplate';
import {
  formatGatewayError,
  hasGatewayCredentials,
  logAiCallInput,
  logAiCallOutput,
  repairOverlongStrings,
} from './gateway';
import { buildLayoutTemplateSystemPrompt, buildLayoutTemplateUserPrompt } from './layoutPrompts';
import { LayoutTemplateSchema, type LayoutTemplate } from './layoutTemplateSchema';
import type { CreationPagePlan, GenerateInput } from './types';

const DEFAULT_MODEL = 'anthropic/claude-sonnet-5';
const LOG_PREFIX = '[layoutTemplateGen]';
const DEFAULT_LLM_TIMEOUT_MS = 120_000;

export type GenerateLayoutTemplateParams = {
  page: CreationPagePlan;
  input: GenerateInput;
  artboard: { width: number; height: number };
  projectType: 'deck' | 'poster';
  chartNeed: number;
  scalarNeed: number;
};

export type GenerateLayoutTemplateResult = {
  template: LayoutTemplate;
  usedFallback: boolean;
};

/**
 * Used only when the rule matcher finds no catalog template. The result is
 * ephemeral — it is never written back to `layout_templates`.
 * Author: Mike
 */
export async function generateLayoutTemplate(
  params: GenerateLayoutTemplateParams,
): Promise<GenerateLayoutTemplateResult> {
  if (!hasGatewayCredentials()) {
    return { template: buildDefaultLayoutTemplate(params), usedFallback: true };
  }

  const model = process.env.LAYOUT_TEMPLATE_MODEL ?? process.env.GENERATION_MODEL ?? DEFAULT_MODEL;
  const system = buildLayoutTemplateSystemPrompt();
  const prompt = buildLayoutTemplateUserPrompt(params);
  const temperature = 0.4;

  logAiCallInput(LOG_PREFIX, 'layout template', {
    model,
    schema: 'LayoutTemplateSchema',
    system,
    prompt,
    temperature,
  });

  try {
    const result = await generateObject({
      model,
      schema: LayoutTemplateSchema,
      system,
      prompt,
      temperature,
      abortSignal: AbortSignal.timeout(Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_TIMEOUT_MS)),
      experimental_repairText: repairOverlongStrings,
    });

    logAiCallOutput(LOG_PREFIX, 'layout template', result);

    return {
      template: {
        ...result.object,
        id: `generated-${params.page.page}`,
        projectType: params.projectType,
        artboard: params.artboard,
      },
      usedFallback: false,
    };
  } catch (error) {
    console.error(`${LOG_PREFIX} Layout generation failed, using built-in default`, {
      model,
      error: formatGatewayError(error),
    });
    return { template: buildDefaultLayoutTemplate(params), usedFallback: true };
  }
}
```

- [ ] **Step 6: Verify types compile**

Run: `npx tsc -b --pretty false`
Expected: no errors

- [ ] **Step 7: Commit**

```bash
git add src/lib/generation/defaultLayoutTemplate.ts src/lib/generation/defaultLayoutTemplate.test.ts src/lib/generation/generateLayoutTemplate.ts
git commit -m "feat(generation): add default template and AI layout fallback"
```

---

### Task 10: Asset materialization

**Files:**
- Create: `src/lib/generation/layoutAssets.ts`
- Test: `src/lib/generation/layoutAssets.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/layoutAssets.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateImageAssetMock = vi.fn();
const uploadUserAssetMock = vi.fn();

vi.mock('./imageGen', () => ({
  generateImageAsset: (...args: unknown[]) => generateImageAssetMock(...args),
}));
vi.mock('../../../api/_lib/userAssets', () => ({
  uploadUserAsset: (...args: unknown[]) => uploadUserAssetMock(...args),
}));

import { materializeLayoutAssets } from './layoutAssets';
import type { GenerateInput } from './types';

const input: GenerateInput = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 1,
  prompt: 'growth',
};

describe('materializeLayoutAssets', () => {
  beforeEach(() => {
    generateImageAssetMock.mockReset();
    uploadUserAssetMock.mockReset();
    generateImageAssetMock.mockResolvedValue({ base64: 'aaa', mediaType: 'image/png' });
    uploadUserAssetMock.mockResolvedValue('asset:generated-1');
  });

  it('generates and uploads one asset per dynamic image entry', async () => {
    const assets = await materializeLayoutAssets({
      fill: {
        components: [
          { id: 'bg', type: 'background', prompt: 'teal caustics' },
          { id: 'hero', type: 'image', prompt: 'abstract growth arrow' },
        ],
      },
      input,
      projectType: 'poster',
      context: { userId: 'user-1' },
    });

    expect(generateImageAssetMock).toHaveBeenCalledTimes(2);
    expect(assets.srcByComponentId).toEqual({ bg: 'asset:generated-1', hero: 'asset:generated-1' });
  });

  it('omits components whose image generation fails', async () => {
    generateImageAssetMock.mockResolvedValueOnce(null);

    const assets = await materializeLayoutAssets({
      fill: { components: [{ id: 'bg', type: 'background', prompt: 'teal caustics' }] },
      input,
      projectType: 'poster',
      context: { userId: 'user-1' },
    });

    expect(assets.srcByComponentId).toEqual({});
  });

  it('skips generation entirely when there are no image prompts', async () => {
    const assets = await materializeLayoutAssets({
      fill: { components: [] },
      input,
      projectType: 'poster',
      context: {},
    });

    expect(generateImageAssetMock).not.toHaveBeenCalled();
    expect(assets.srcByComponentId).toEqual({});
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/layoutAssets.test.ts`
Expected: FAIL — `Failed to resolve import "./layoutAssets"`

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/generation/layoutAssets.ts
import { uploadUserAsset, type UserAssetKind } from '../../../api/_lib/userAssets';
import { aspectRatioLabel } from './artboard';
import { generateImageAsset, type GeneratedImage } from './imageGen';
import { RASTER_IMAGE_MODEL } from './imageModels';
import { buildBackgroundImagePrompt } from './pageAssets';
import type { LayoutContentFill } from './layoutContentSchema';
import type { GenerateInput } from './types';

const LOG_PREFIX = '[layoutAssets]';

export type LayoutAssetContext = {
  jobId?: string;
  projectId?: string;
  userId?: string;
};

export type LayoutAssets = {
  /** Component id → `asset:` src for generated imagery. */
  srcByComponentId: Record<string, string>;
};

export type MaterializeLayoutAssetsParams = {
  fill: LayoutContentFill;
  input: GenerateInput;
  projectType: 'deck' | 'poster';
  context: LayoutAssetContext;
};

async function persist(
  image: GeneratedImage,
  prompt: string,
  kind: UserAssetKind,
  context: LayoutAssetContext,
): Promise<string | null> {
  if (!context.userId) {
    console.warn(`${LOG_PREFIX} Skipping upload because userId is missing`, { kind });
    return null;
  }

  try {
    return await uploadUserAsset({
      bytes: Buffer.from(image.base64, 'base64'),
      jobId: context.jobId,
      kind,
      mediaType: image.mediaType,
      prompt,
      source: 'ai',
      userId: context.userId,
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to upload generated asset`, { error, kind });
    return null;
  }
}

/** Turn dynamic background/image prompts into uploaded `asset:` srcs. Static
 * colours, gradients and srcs never reach the image model. */
export async function materializeLayoutAssets(
  params: MaterializeLayoutAssetsParams,
): Promise<LayoutAssets> {
  const requests = params.fill.components.flatMap((entry) => {
    if (entry.type === 'background') {
      return [
        {
          id: entry.id,
          kind: 'background' as const,
          prompt: buildBackgroundImagePrompt(entry.prompt, params.input),
        },
      ];
    }
    if (entry.type === 'image') {
      return [{ id: entry.id, kind: 'hero' as const, prompt: entry.prompt }];
    }
    return [];
  });

  if (requests.length === 0) {
    return { srcByComponentId: {} };
  }

  const results = await Promise.all(
    requests.map(async (request) => {
      const image = await generateImageAsset({
        model: RASTER_IMAGE_MODEL,
        prompt: request.prompt,
        aspectRatio: aspectRatioLabel(params.input.aspectRatio, params.projectType),
        projectType: params.projectType,
      });

      if (!image) {
        return null;
      }

      const src = await persist(image, request.prompt, request.kind, params.context);
      return src ? ([request.id, src] as const) : null;
    }),
  );

  return {
    srcByComponentId: Object.fromEntries(
      results.filter((entry): entry is readonly [string, string] => entry !== null),
    ),
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/layoutAssets.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/layoutAssets.ts src/lib/generation/layoutAssets.test.ts
git commit -m "feat(generation): materialize layout image assets"
```

---

### Task 11: Canvas mapper

**Files:**
- Create: `src/lib/generation/mapLayoutToCanvas.ts`
- Test: `src/lib/generation/mapLayoutToCanvas.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/mapLayoutToCanvas.test.ts
import { describe, expect, it } from 'vitest';
import { mapLayoutToCanvas } from './mapLayoutToCanvas';
import type { LayoutTemplate } from './layoutTemplateSchema';
import type { CreationPagePlan, GenerateInput } from './types';

const template = {
  id: 'poster-a',
  version: 1,
  name: 'Poster A',
  projectType: 'poster',
  artboard: { width: 720, height: 900 },
  capabilities: { chartCount: 1, scalarCount: 0 },
  components: [
    {
      id: 'bg',
      type: 'background',
      content: { mode: 'static', value: { kind: 'color', color: '#F5C542' } },
    },
    {
      id: 'title',
      type: 'text',
      frame: { x: 72, y: 90, width: 576, height: 90 },
      role: 'headline',
      fontSize: 48,
      fontWeight: 800,
      align: 'left',
      color: '#111111',
      content: { mode: 'dynamic' },
    },
    {
      id: 'note',
      type: 'text',
      frame: { x: 72, y: 200, width: 576, height: 40 },
      role: 'caption',
      fontSize: 16,
      fontWeight: 600,
      align: 'left',
      color: '#333333',
      content: { mode: 'static', value: { text: 'Source: internal' } },
    },
    {
      id: 'chart-0',
      type: 'chart',
      frame: { x: 72, y: 360, width: 576, height: 450 },
      allowedChartTypes: ['bar'],
      dataBinding: { kind: 'chart', slot: 0 },
      content: { mode: 'dynamic' },
    },
    {
      id: 'divider',
      type: 'shape',
      frame: { x: 72, y: 300, width: 576, height: 4 },
      shapeKind: 'rect',
      content: { mode: 'static' },
    },
  ],
} as LayoutTemplate;

const page: CreationPagePlan = {
  page: 1,
  prompt: 'growth',
  name: 'Growth',
  headline: 'Revenue keeps climbing',
  data: [{ xAxis: ['q1', 'q2'], series: [[1, 2]] }],
};

const input: GenerateInput = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'en',
  languageLabel: 'English',
  pageCount: 1,
  prompt: 'growth',
};

describe('mapLayoutToCanvas', () => {
  it('scales frames into the target artboard', () => {
    const { slide } = mapLayoutToCanvas({
      template,
      fill: { components: [{ id: 'title', type: 'text', text: 'Revenue keeps climbing' }] },
      assets: { srcByComponentId: {} },
      page,
      input,
      artboard: { width: 1440, height: 1800 },
      projectType: 'poster',
      pageIndex: 0,
    });

    const title = slide.elements.find((element) => element.id === 'page-1-title');
    expect(title).toMatchObject({ x: 144, y: 180, width: 1152, height: 180, fontSize: 96 });
  });

  it('uses the static background fill', () => {
    const { slide } = mapLayoutToCanvas({
      template,
      fill: { components: [] },
      assets: { srcByComponentId: {} },
      page,
      input,
      artboard: { width: 720, height: 900 },
      projectType: 'poster',
      pageIndex: 0,
    });

    expect(slide.background).toEqual({ fill: { kind: 'color', value: '#F5C542' } });
  });

  it('prefers a generated background image over the static fill', () => {
    const { slide } = mapLayoutToCanvas({
      template,
      fill: { components: [{ id: 'bg', type: 'background', prompt: 'teal' }] },
      assets: { srcByComponentId: { bg: 'asset:bg-1' } },
      page,
      input,
      artboard: { width: 720, height: 900 },
      projectType: 'poster',
      pageIndex: 0,
    });

    expect(slide.background).toEqual({ image: { src: 'asset:bg-1', fit: 'cover' } });
  });

  it('renders static text without a fill entry', () => {
    const { slide } = mapLayoutToCanvas({
      template,
      fill: { components: [] },
      assets: { srcByComponentId: {} },
      page,
      input,
      artboard: { width: 720, height: 900 },
      projectType: 'poster',
      pageIndex: 0,
    });

    expect(slide.elements.find((element) => element.id === 'page-1-note')).toMatchObject({
      content: 'Source: internal',
    });
  });

  it('skips dynamic text with no fill entry and warns about shapes', () => {
    const { slide, warnings } = mapLayoutToCanvas({
      template,
      fill: { components: [] },
      assets: { srcByComponentId: {} },
      page,
      input,
      artboard: { width: 720, height: 900 },
      projectType: 'poster',
      pageIndex: 0,
    });

    expect(slide.elements.some((element) => element.id === 'page-1-title')).toBe(false);
    expect(slide.elements.some((element) => element.id === 'page-1-divider')).toBe(false);
    expect(warnings.join(' ')).toContain('shape');
  });

  it('builds a chart element from the bound page data', () => {
    const { slide } = mapLayoutToCanvas({
      template,
      fill: {
        components: [{ id: 'chart-0', type: 'chart', chartType: 'bar', dataIndex: 0, title: 'Q growth' }],
      },
      assets: { srcByComponentId: {} },
      page,
      input,
      artboard: { width: 720, height: 900 },
      projectType: 'poster',
      pageIndex: 0,
    });

    expect(slide.elements.find((element) => element.id === 'page-1-chart-0')).toMatchObject({
      type: 'chart',
      chartType: 'bar',
      title: 'Q growth',
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/mapLayoutToCanvas.test.ts`
Expected: FAIL — `Failed to resolve import "./mapLayoutToCanvas"`

- [ ] **Step 3: Write the implementation**

```ts
// src/lib/generation/mapLayoutToCanvas.ts
import {
  createDefaultChartElement,
  createDefaultImageElement,
  createDefaultTextElement,
  type CanvasElement,
  type CanvasSlide,
  type SlideBackground,
} from '../canvasModel';
import { getDefaultChartSettings } from '../chartSettings';
import { normalizeCanvasFontFamily } from '../fonts';
import { DEFAULT_PROJECT_ACCENT } from '../projectCatalog';
import { inferChartTypeFromData } from './chartResolver';
import { buildPalette } from './layoutTemplates';
import { fillEntriesById, type LayoutContentFill } from './layoutContentSchema';
import { isChartDataItem, pageDataToChartData } from './pageDataUtils';
import type { LayoutAssets } from './layoutAssets';
import type { LayoutTemplate } from './layoutTemplateSchema';
import type { CreationPagePlan, GenerateInput } from './types';

export type MapLayoutToCanvasParams = {
  template: LayoutTemplate;
  fill: LayoutContentFill;
  assets: LayoutAssets;
  page: CreationPagePlan;
  input: GenerateInput;
  artboard: { width: number; height: number };
  projectType: 'deck' | 'poster';
  pageIndex: number;
};

type Scale = { x: number; y: number; font: number };

function buildScale(template: LayoutTemplate, artboard: { width: number; height: number }): Scale {
  const x = artboard.width / template.artboard.width;
  const y = artboard.height / template.artboard.height;
  // Font size follows the smaller axis so scaled type never overflows its frame.
  return { x, y, font: Math.min(x, y) };
}

/**
 * Turn a filled layout template into one canvas slide. Geometry comes from the
 * template, content from the fill, imagery from materialized assets.
 * Author: Mike
 */
export function mapLayoutToCanvas(
  params: MapLayoutToCanvasParams,
): { slide: CanvasSlide; warnings: string[] } {
  const warnings: string[] = [];
  const pageNumber = params.pageIndex + 1;
  const scale = buildScale(params.template, params.artboard);
  const entries = fillEntriesById(params.fill);
  const elements: CanvasElement[] = [];
  let background: SlideBackground | undefined;

  const ordered = [...params.template.components].sort(
    (a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0),
  );

  for (const component of ordered) {
    const id = `page-${pageNumber}-${component.id}`;
    const entry = entries.get(component.id);

    if (component.type === 'background') {
      const generatedSrc = params.assets.srcByComponentId[component.id];
      if (generatedSrc) {
        background = { image: { src: generatedSrc, fit: 'cover' } };
      } else if (component.content.mode === 'static') {
        const value = component.content.value;
        background =
          value.kind === 'image'
            ? { image: { src: value.src, fit: 'cover' } }
            : {
                fill: {
                  kind: value.kind === 'gradient' ? 'gradient' : 'color',
                  value: value.kind === 'gradient' ? value.value : value.color,
                },
              };
      } else {
        warnings.push(`Page ${pageNumber}: background image was not generated.`);
      }
      continue;
    }

    if (component.type === 'shape') {
      warnings.push(`Page ${pageNumber}: shape component ${component.id} is not supported yet.`);
      continue;
    }

    const frame = {
      x: Math.round(component.frame.x * scale.x),
      y: Math.round(component.frame.y * scale.y),
      width: Math.round(component.frame.width * scale.x),
      height: Math.round(component.frame.height * scale.y),
    };

    if (component.type === 'text') {
      const content =
        component.content.mode === 'static'
          ? component.content.value.text
          : entry?.type === 'text'
            ? entry.text
            : null;
      if (!content) {
        continue;
      }

      elements.push({
        ...createDefaultTextElement(id, frame),
        name: `Text ${component.role}`,
        content,
        role: component.role,
        align: component.align,
        color: component.color,
        fontFamily: normalizeCanvasFontFamily(component.fontFamily ?? '', component.role),
        fontWeight: component.fontWeight,
        fontSize: Math.max(8, Math.round(component.fontSize * scale.font)),
      });
      continue;
    }

    if (component.type === 'image') {
      const src =
        params.assets.srcByComponentId[component.id] ??
        (component.content.mode === 'static' ? component.content.value.src : null);
      if (!src) {
        warnings.push(`Page ${pageNumber}: image ${component.id} had no source and was skipped.`);
        continue;
      }

      elements.push({
        ...createDefaultImageElement(id, frame),
        name: `Image ${component.id}`,
        alt: params.page.headline ?? params.input.prompt,
        fit: component.fit ?? 'cover',
        opacity: component.opacity,
        src,
      });
      continue;
    }

    // chart
    const staticValue = component.content.mode === 'static' ? component.content.value : null;
    const chartEntry = entry?.type === 'chart' ? entry : null;
    const dataIndex = chartEntry?.dataIndex ?? params.page.data.findIndex(isChartDataItem);
    const block = dataIndex >= 0 ? params.page.data[dataIndex] : undefined;
    if (!block || !isChartDataItem(block)) {
      warnings.push(`Page ${pageNumber}: chart ${component.id} had no usable data and was skipped.`);
      continue;
    }

    const chartData = pageDataToChartData(block);
    const preferred =
      chartEntry?.chartType ?? staticValue?.chartType ?? component.allowedChartTypes[0];
    const chartType = inferChartTypeFromData(chartData, preferred, params.projectType);
    const title = chartEntry?.title ?? staticValue?.title ?? params.page.headline ?? 'Chart';
    const defaults = getDefaultChartSettings(chartType);

    elements.push({
      ...createDefaultChartElement(id, frame),
      name: title,
      chartType,
      title,
      seriesLabel: chartEntry?.seriesLabel ?? staticValue?.seriesLabel ?? 'Value',
      palette: buildPalette(DEFAULT_PROJECT_ACCENT),
      data: chartData,
      chartSettings: { ...defaults, showTitle: false },
    });
  }

  return {
    slide: {
      id: `slide-${pageNumber}`,
      name: params.page.name ?? `Page ${params.page.page}`,
      artboard: params.artboard,
      background,
      elements,
    },
    warnings,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/mapLayoutToCanvas.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/generation/mapLayoutToCanvas.ts src/lib/generation/mapLayoutToCanvas.test.ts
git commit -m "feat(generation): map filled layout templates to canvas slides"
```

---

### Task 12: Page count rules

**Files:**
- Modify: `src/lib/generation/creationPlan.ts:30-50`
- Modify: `src/lib/generation/prompts.ts:25`
- Test: `src/lib/generation/creationPlan.test.ts` (extend the file created in Task 2B)

- [ ] **Step 1: Write the failing test**

Add `MAX_AUTO_PAGES` to the existing `./creationPlan` import at the top of the file, then append
the helper and the new suite. `baseInput` already exists in the file — do not redeclare it.

```ts
// appended to src/lib/generation/creationPlan.test.ts
function planWithPages(count: number): CreationPlan {
  return {
    projectName: 'Growth',
    projectType: 'deck',
    pages: Array.from({ length: count }, (_, index) => ({
      page: index + 1,
      prompt: `page ${index + 1}`,
      description: `what page ${index + 1} says`,
      data: [],
    })),
  };
}

describe('normalizeCreationPlan', () => {
  it('caps auto page counts at the maximum', () => {
    const plan = normalizeCreationPlan(planWithPages(9), baseInput);
    expect(plan.pages).toHaveLength(MAX_AUTO_PAGES);
    expect(plan.pages.map((page) => page.page)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('keeps fewer pages when auto planning produced fewer', () => {
    const plan = normalizeCreationPlan(planWithPages(2), baseInput);
    expect(plan.pages).toHaveLength(2);
  });

  it('trims to an explicit page count', () => {
    const plan = normalizeCreationPlan(planWithPages(5), { ...baseInput, pageCount: 3 });
    expect(plan.pages).toHaveLength(3);
  });

  it('pads up to an explicit page count when the model returned too few', () => {
    const plan = normalizeCreationPlan(planWithPages(1), { ...baseInput, pageCount: 3 });
    expect(plan.pages).toHaveLength(3);
    expect(plan.pages[2].page).toBe(3);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/creationPlan.test.ts`
Expected: FAIL — `MAX_AUTO_PAGES` is not exported

- [ ] **Step 3: Update `normalizeCreationPlan`**

Replace the body of `normalizeCreationPlan` in `src/lib/generation/creationPlan.ts` with:

```ts
export const MAX_AUTO_PAGES = 6;

export function normalizeCreationPlan(plan: CreationPlan, input: GenerateInput): CreationPlan {
  const requested =
    input.pageCount === 'auto'
      ? Math.min(Math.max(plan.pages.length, 1), MAX_AUTO_PAGES)
      : Math.max(1, Math.round(Number(input.pageCount)));

  const source = plan.pages.slice(0, requested);
  while (source.length < requested) {
    const template = source[source.length - 1] ?? plan.pages[0];
    source.push({
      page: source.length + 1,
      prompt: template?.prompt ?? input.prompt,
      description: template?.description ?? input.prompt,
      data: [],
    });
  }

  const pages = source.map((page, index) =>
    derivePageLabels({ ...page, page: index + 1, data: page.data ?? [] }, input),
  );

  return {
    ...plan,
    projectName: plan.projectName || titleFromPrompt(input.prompt),
    projectType: pages.length === 1 ? 'poster' : plan.projectType,
    pages,
  };
}
```

- [ ] **Step 4: Tighten the planning prompt**

In `src/lib/generation/prompts.ts`, replace the auto page-count line:

```ts
    '- When pageCount is "auto", choose 1 to 6 pages that best fit the content. Never exceed 6.',
    '- When pageCount is a number, return exactly that many pages.',
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/creationPlan.test.ts`
Expected: PASS (7 tests — 3 from Task 2B plus 4 new)

- [ ] **Step 6: Commit**

```bash
git add src/lib/generation/creationPlan.ts src/lib/generation/creationPlan.test.ts src/lib/generation/prompts.ts
git commit -m "feat(generation): enforce explicit and auto page count limits"
```

---

### Task 13: Wire the pipeline

**Files:**
- Modify: `src/lib/generation/runPipeline.ts:60-105`

- [ ] **Step 1: Replace the per-page loop**

In `src/lib/generation/runPipeline.ts`, replace the `generateSlotProtocol` / `generatePageAssets` / `composePageSlide` imports and the page loop:

```ts
import { resolveArtboardSize } from './artboard';
import { createCreationPlan } from './creationPlan';
import { GenerationError } from './errors';
import { fillLayoutContent } from './fillLayoutContent';
import { generateLayoutTemplate } from './generateLayoutTemplate';
import { ingestFiles } from './ingest';
import { loadLayoutTemplates } from './layoutTemplateCatalog';
import { materializeLayoutAssets } from './layoutAssets';
import { mapLayoutToCanvas } from './mapLayoutToCanvas';
import { buildProjectFromCreationPlan, composeCreationDocument } from './pageComposer';
import { describePageDataNeeds } from './pageDataUtils';
import { buildDataProfile } from './profile';
import { selectLayoutTemplate } from './selectLayoutTemplate';
import type { GenerateInput, GenerateResult, GenerationProgress } from './types';
```

```ts
  const artboard = resolveArtboardSize(input.aspectRatio, plan.projectType, input.artboard);
  const targetAspectRatio = artboard.width / artboard.height;
  const catalog = await loadLayoutTemplates({ projectType: plan.projectType });

  const pageResults = await Promise.all(
    plan.pages.map(async (page, index) => {
      const pageWarnings: string[] = [];
      const { chartNeed, scalarNeed } = describePageDataNeeds(page);

      await report('generating_layouts', 40);
      let template = selectLayoutTemplate({
        templates: catalog,
        aspectRatio: targetAspectRatio,
        chartNeed,
        scalarNeed,
      });

      if (!template) {
        const generated = await generateLayoutTemplate({
          page,
          input,
          artboard,
          projectType: plan.projectType,
          chartNeed,
          scalarNeed,
        });
        template = generated.template;
        pageWarnings.push(
          generated.usedFallback
            ? `Page ${index + 1}: no template matched; used the built-in default layout.`
            : `Page ${index + 1}: no template matched; generated a layout for this page.`,
        );
      }

      const filled = await fillLayoutContent(template, page, input);
      if (filled.usedFallback) {
        pageWarnings.push(`Page ${index + 1}: content fill fell back to plan copy.`);
      }

      await report('generating_assets', 55);
      const assets = await materializeLayoutAssets({
        fill: filled.fill,
        input,
        projectType: plan.projectType,
        context: { jobId: options.jobId, projectId: options.projectId, userId: options.userId },
      });

      const { slide, warnings: mapWarnings } = mapLayoutToCanvas({
        template,
        fill: filled.fill,
        assets,
        page,
        input,
        artboard,
        projectType: plan.projectType,
        pageIndex: index,
      });

      completedPages += 1;
      const pageProgress = 30 + Math.round((completedPages / pageCount) * 60);
      await report(`page_${completedPages}_of_${pageCount}`, pageProgress);

      return { slide, warnings: [...pageWarnings, ...mapWarnings] };
    }),
  );
```

- [ ] **Step 2: Type-check and run the whole suite**

Run: `npx tsc -b --pretty false && npm test`
Expected: no type errors; all tests pass. `pageComposer.test.ts` still passes because `composeCreationDocument` and `buildProjectFromCreationPlan` are untouched.

- [ ] **Step 3: Commit**

```bash
git add src/lib/generation/runPipeline.ts
git commit -m "feat(generation): drive compose pages from layout templates"
```

---

### Task 14: Seed templates

**Files:**
- Create: `src/lib/generation/templateSeeds/poster-headline-1chart-4x5.json`
- Create: `src/lib/generation/templateSeeds/poster-kpi-1chart-4x5.json`
- Create: `src/lib/generation/templateSeeds/poster-copy-only-4x5.json`
- Create: `src/lib/generation/templateSeeds.test.ts`
- Create: `scripts/seed-layout-templates.mjs`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/generation/templateSeeds.test.ts
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LayoutTemplateSchema } from './layoutTemplateSchema';

const seedDir = join(dirname(fileURLToPath(import.meta.url)), 'templateSeeds');

describe('layout template seeds', () => {
  const files = readdirSync(seedDir).filter((file) => file.endsWith('.json'));

  it('ships at least three seed templates', () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
  });

  it.each(files)('%s is a valid layout template', (file) => {
    const document = JSON.parse(readFileSync(join(seedDir, file), 'utf8'));
    const result = LayoutTemplateSchema.safeParse(document);
    expect(result.success, JSON.stringify(result.success ? [] : result.error.issues, null, 2)).toBe(
      true,
    );
    expect(`${document.id}.json`).toBe(file);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/generation/templateSeeds.test.ts`
Expected: FAIL — `ENOENT: no such file or directory ... templateSeeds`

- [ ] **Step 3: Write the seed documents**

```json
// src/lib/generation/templateSeeds/poster-headline-1chart-4x5.json
{
  "id": "poster-headline-1chart-4x5",
  "version": 1,
  "name": "Headline + Chart",
  "projectType": "poster",
  "artboard": { "width": 720, "height": 900 },
  "tags": ["chart", "editorial"],
  "capabilities": { "chartCount": 1, "scalarCount": 0 },
  "components": [
    {
      "id": "bg",
      "type": "background",
      "content": { "mode": "dynamic", "hint": "Full-bleed atmospheric backdrop matching the page theme" }
    },
    {
      "id": "headline",
      "type": "text",
      "frame": { "x": 50, "y": 54, "width": 620, "height": 110 },
      "role": "headline",
      "fontSize": 54,
      "fontWeight": 800,
      "align": "left",
      "color": "#ffffff",
      "maxChars": 60,
      "content": { "mode": "dynamic" }
    },
    {
      "id": "subheadline",
      "type": "text",
      "frame": { "x": 50, "y": 176, "width": 540, "height": 64 },
      "role": "subheadline",
      "fontSize": 24,
      "fontWeight": 500,
      "align": "left",
      "color": "#e8f1ff",
      "maxChars": 120,
      "content": { "mode": "dynamic" }
    },
    {
      "id": "chart-0",
      "type": "chart",
      "frame": { "x": 50, "y": 300, "width": 620, "height": 520 },
      "allowedChartTypes": ["bar", "line", "area"],
      "dataBinding": { "kind": "chart", "slot": 0 },
      "content": { "mode": "dynamic" }
    }
  ]
}
```

```json
// src/lib/generation/templateSeeds/poster-kpi-1chart-4x5.json
{
  "id": "poster-kpi-1chart-4x5",
  "version": 1,
  "name": "KPI row + Chart",
  "projectType": "poster",
  "artboard": { "width": 720, "height": 900 },
  "tags": ["chart", "kpi"],
  "capabilities": { "chartCount": 1, "scalarCount": 3 },
  "components": [
    {
      "id": "bg",
      "type": "background",
      "content": { "mode": "dynamic", "hint": "Deep gradient backdrop with soft light, no subjects" }
    },
    {
      "id": "headline",
      "type": "text",
      "frame": { "x": 50, "y": 48, "width": 620, "height": 96 },
      "role": "headline",
      "fontSize": 48,
      "fontWeight": 800,
      "align": "left",
      "color": "#ffffff",
      "maxChars": 50,
      "content": { "mode": "dynamic" }
    },
    {
      "id": "stat-0",
      "type": "text",
      "frame": { "x": 50, "y": 180, "width": 190, "height": 72 },
      "role": "stat",
      "fontSize": 42,
      "fontWeight": 800,
      "align": "left",
      "color": "#fbbc04",
      "dataBinding": { "kind": "scalar", "slot": 0 },
      "content": { "mode": "dynamic" }
    },
    {
      "id": "stat-1",
      "type": "text",
      "frame": { "x": 265, "y": 180, "width": 190, "height": 72 },
      "role": "stat",
      "fontSize": 42,
      "fontWeight": 800,
      "align": "left",
      "color": "#ffffff",
      "dataBinding": { "kind": "scalar", "slot": 1 },
      "content": { "mode": "dynamic" }
    },
    {
      "id": "stat-2",
      "type": "text",
      "frame": { "x": 480, "y": 180, "width": 190, "height": 72 },
      "role": "stat",
      "fontSize": 42,
      "fontWeight": 800,
      "align": "left",
      "color": "#ffffff",
      "dataBinding": { "kind": "scalar", "slot": 2 },
      "content": { "mode": "dynamic" }
    },
    {
      "id": "chart-0",
      "type": "chart",
      "frame": { "x": 50, "y": 300, "width": 620, "height": 520 },
      "allowedChartTypes": ["bar", "line", "area", "pie"],
      "dataBinding": { "kind": "chart", "slot": 0 },
      "content": { "mode": "dynamic" }
    }
  ]
}
```

```json
// src/lib/generation/templateSeeds/poster-copy-only-4x5.json
{
  "id": "poster-copy-only-4x5",
  "version": 1,
  "name": "Statement poster",
  "projectType": "poster",
  "artboard": { "width": 720, "height": 900 },
  "tags": ["copy"],
  "capabilities": { "chartCount": 0, "scalarCount": 0 },
  "components": [
    {
      "id": "bg",
      "type": "background",
      "content": { "mode": "dynamic", "hint": "Bold editorial backdrop, high contrast, no text" }
    },
    {
      "id": "headline",
      "type": "text",
      "frame": { "x": 60, "y": 220, "width": 600, "height": 240 },
      "role": "headline",
      "fontSize": 68,
      "fontWeight": 800,
      "align": "left",
      "color": "#ffffff",
      "maxChars": 80,
      "content": { "mode": "dynamic" }
    },
    {
      "id": "body",
      "type": "text",
      "frame": { "x": 60, "y": 500, "width": 560, "height": 200 },
      "role": "body",
      "fontSize": 26,
      "fontWeight": 500,
      "align": "left",
      "color": "#e8f1ff",
      "maxChars": 280,
      "content": { "mode": "dynamic" }
    }
  ]
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/generation/templateSeeds.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 5: Write the seed script**

```js
// scripts/seed-layout-templates.mjs
// Upserts layout template seeds into Supabase. Author: Mike
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const seedDir = join(dirname(fileURLToPath(import.meta.url)), '../src/lib/generation/templateSeeds');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
  process.exit(1);
}

const rows = readdirSync(seedDir)
  .filter((file) => file.endsWith('.json'))
  .map((file) => {
    const document = JSON.parse(readFileSync(join(seedDir, file), 'utf8'));
    return {
      id: document.id,
      version: document.version,
      name: document.name,
      project_type: document.projectType,
      artboard_width: document.artboard.width,
      artboard_height: document.artboard.height,
      aspect_ratio: document.artboard.width / document.artboard.height,
      chart_count: document.capabilities.chartCount,
      scalar_count: document.capabilities.scalarCount,
      tags: document.tags ?? null,
      document,
      enabled: true,
      updated_at: new Date().toISOString(),
    };
  });

const client = createClient(url, key, { auth: { persistSession: false } });
const { error } = await client.from('layout_templates').upsert(rows, { onConflict: 'id' });

if (error) {
  console.error('Seed failed:', error.message);
  process.exit(1);
}

console.info(`Seeded ${rows.length} layout templates.`);
```

- [ ] **Step 6: Run the seed script**

Run: `node scripts/seed-layout-templates.mjs`
Expected: `Seeded 3 layout templates.`

- [ ] **Step 7: Commit**

```bash
git add src/lib/generation/templateSeeds src/lib/generation/templateSeeds.test.ts scripts/seed-layout-templates.mjs
git commit -m "feat(generation): seed initial poster layout templates"
```

---

### Task 14B: Read-only template endpoint

The table has no RLS policies, so the browser cannot query it directly. This endpoint is
the only read path the frontend gets; admin CRUD is a later project.

**Files:**
- Create: `server/api/layout-templates.get.ts`

- [ ] **Step 1: Write the handler**

```ts
// server/api/layout-templates.get.ts
import { defineEventHandler } from 'nitro/h3';
import { getSupabaseAdmin } from '../../api/_lib/supabaseAdmin';
import { authenticateRequest, json } from '../lib/http';

/**
 * Read-only layout template listing for signed-in users. Writes are admin-only
 * and never exposed here.
 * Author: Mike
 */
export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  try {
    const projectType = new URL(event.req.url).searchParams.get('projectType');
    let query = getSupabaseAdmin()
      .from('layout_templates')
      .select('id, name, project_type, artboard_width, artboard_height, chart_count, scalar_count, tags')
      .eq('enabled', true)
      .order('id', { ascending: true });

    if (projectType === 'poster' || projectType === 'deck') {
      query = query.eq('project_type', projectType);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }

    return json({
      items: (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        projectType: row.project_type,
        artboard: { width: row.artboard_width, height: row.artboard_height },
        capabilities: { chartCount: row.chart_count, scalarCount: row.scalar_count },
        tags: row.tags ?? [],
      })),
    });
  } catch (error) {
    console.error('[api/layout-templates] failed', { error, userId: auth.user.id });
    return json(
      {
        code: 'LAYOUT_TEMPLATES_FAILED',
        message: error instanceof Error ? error.message : 'Could not load layout templates.',
      },
      500,
    );
  }
});
```

- [ ] **Step 2: Verify the endpoint**

Run the dev server (`npm run dev:vercel`), then with a signed-in session call
`GET /api/layout-templates?projectType=poster`.
Expected: `200` with the three seeded templates; no `document` field in the payload.
Calling it without an auth header returns the standard `401` from `authenticateRequest`.

- [ ] **Step 3: Commit**

```bash
git add server/api/layout-templates.get.ts
git commit -m "feat(api): list layout templates for signed-in users"
```

---

### Task 15: Full verification

**Files:** none

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: all suites pass

- [ ] **Step 2: Type-check and build**

Run: `npx tsc -b --pretty false`
Expected: no errors

- [ ] **Step 3: Generate one poster end to end**

Run the app (`npm run dev:vercel`), submit a compose request with one uploaded CSV, aspect ratio 4:5, page count 1.
Expected: the job reaches `succeeded`; the produced slide uses one of the seeded templates (check server logs for `[layoutFill]` and the absence of `[slotProtocol]`), text sits inside its frames, and the chart renders the uploaded data.

- [ ] **Step 4: Verify the auto page cap**

Submit a compose request with page count `auto` and a data file covering many themes.
Expected: at most 6 slides; `generation_jobs.progress` reaches 100 and credits settle against the actual page count.

- [ ] **Step 5: Commit any fixes**

```bash
git add -A
git commit -m "fix(generation): address layout template pipeline verification findings"
```

---

## Notes for the implementer

- `PosterSlotProtocol`, `slotProtocol.ts`, `fallbackLayout.ts`, and the layout half of `composePageSlide` become dead once Task 13 lands. Leave them in place for this plan; removing them is a separate cleanup once the new path has run in production.
- `pageAssets.ts` is still imported for `buildBackgroundImagePrompt`. Do not delete it.
- Templates are the source of truth for geometry. If a layout looks wrong, fix the template row — never patch geometry in the mapper.
