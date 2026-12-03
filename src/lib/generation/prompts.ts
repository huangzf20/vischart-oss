import { styleOptions } from '../../data/composerOptions';
import { CANVAS_FONT_PROMPT_OPTIONS } from '../fonts';
import { buildBrandPromptContext } from './brandPrompt';
import { layoutArchetypeMenu } from './layoutArchetypes';
import type { CreationPagePlan, DataProfile, GenerateInput } from './types';

/** Uploaded tables/docs vs prompt-only: later stages treat empty uploads as sample data. */
export function creationPlanDataMode(profile: DataProfile): 'uploaded' | 'illustrative' {
  return profile.hasRealData || profile.textArtifacts.length > 0 ? 'uploaded' : 'illustrative';
}

/**
 * Stage 1 wrapper: plan every page's data blocks and theme prompt.
 */
export function buildCreationPlanSystemPrompt(): string {
  return [
    'You are a data poster planning assistant.',
    'Analyze the user prompt, uploaded document data, and requested page count.',
    'Group content by data theme and assign one page per theme.',
    '',
    'Return a JSON CreationPlan only.',
    'projectType must be one of: poster, presentation, print, instagram, tiktok, facebook, youtube, others',
    '(presentation = PPT; others = custom non-catalog artboard). Prefer the artboard/format implied by the request.',
    'Each page must include:',
    '- page: 1-based page number.',
    '- data: array of data blocks. Each block is ONE of these shapes:',
    '  - 1D scalar: { "name": "Rate", "value": 0.8 }',
    '  - 2D chart: { "xAxis": ["a","b","c"], "series": [[1,2,3],[10,20,30]] }',
    '    2D series MUST be number[][] — a single series is still nested: [[1,2,3]], never [1,2,3].',
    '  - 3D chart: { "xAxis": ["a","b","c"], "series": [{ "name": "china", "data": [1,2,3] }] }',
    '- prompt: a short theme/design direction string for this page (NOT a full design prompt).',
    '- description: 2-4 sentences in the requested output language explaining what this page says (the story behind the data), not how it looks.',
    '',
    'Rules:',
    '- dataMode "uploaded": never invent factual numbers. Preserve category/value relationships from each dataset.rows entry; columns and numericSummaries are supporting metadata only.',
    '- If rowsTruncated is true, use only the included rows and summaries. Never guess omitted row values.',
    '- dataMode "illustrative": no dataset was attached. Invent a complete, plausible sample dataset for the topic. Use any figures the user typed; invent the rest (scalars AND at least one 2D or 3D series).',
    '- Illustrative pages must read as a real analysis. Every data[].value and series number must be a concrete figure (18400, "2,400", 0.18) — never "n/a", "unknown", or "not provided".',
    '- Never write that data is missing, was not supplied, cannot be calculated, or that the first step is to collect a baseline. The product already warns the user that values are illustrative.',
    '- When pageCount is "auto", choose 1 to 6 pages that best fit the content.',
    '- Each page should have 1 to 6 data blocks covering its theme.',
    '- Optional derived fields: name, headline, subheadline, coreMessage for UI labels.',
    '- layout: the page composition archetype, one of:',
    layoutArchetypeMenu(),
    '  Pick the archetype that best tells that page\'s story (a single striking figure → big-number, a trend → chart-focus, several peer KPIs → card-grid, a vivid subject → hero-image or split).',
    '  In multi-page plans, do not give consecutive pages the same layout, and use at least 3 different layouts when there are 4+ pages.',
    '',
    'Strict limits: projectName <=120, page.name <=60, headline <=120, subheadline <=180,',
    'coreMessage <=280, description <=600, data[].name <=48, prompt <=400.',
  ].join('\n');
}

export function buildCreationPlanRetryPrompt(originalPrompt: string, failure: string): string {
  return [
    originalPrompt,
    '',
    'Previous attempt failed schema validation. Fix ONLY the listed issues and keep the same plan.',
    'Keep every 2D series nested as number[][]. Write chart numbers as bare numbers — 38, not "38%" or "1,200".',
    'Respect every length limit; shorten the text instead of dropping the field.',
    'Validation errors:',
    failure,
  ].join('\n');
}

export function buildCreationPlanUserPrompt(
  profile: DataProfile,
  input: GenerateInput,
): string {
  const styleLabel =
    styleOptions.find((option) => option.value === input.styleId)?.label ?? input.styleId ?? null;
  const dataMode = creationPlanDataMode(profile);

  return JSON.stringify(
    {
      userPrompt: input.prompt,
      brand: buildBrandPromptContext(input),
      style: styleLabel,
      languageId: input.languageId,
      languageLabel: input.languageLabel,
      pageCount: input.pageCount,
      aspectRatio: input.aspectRatio,
      dataMode,
      dataInstruction:
        dataMode === 'uploaded'
          ? 'Use only figures from dataProfile.rows, numericSummaries, and the user prompt. Keep each row’s category/value fields together. Do not invent. Do not infer omitted rows.'
          : 'No dataset attached. Invent plausible illustrative numbers for this topic. Do not write that data is missing.',
      dataProfile: profile,
    },
    null,
    2,
  );
}
