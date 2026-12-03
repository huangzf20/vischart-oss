import { describe, expect, it } from 'vitest';
import {
  buildCreationPlanRetryPrompt,
  buildCreationPlanSystemPrompt,
  buildCreationPlanUserPrompt,
  creationPlanDataMode,
} from './prompts';
import type { DataProfile, GenerateInput } from './types';

const emptyProfile: DataProfile = {
  hasRealData: false,
  datasets: [],
  textArtifacts: [],
};

const uploadedProfile: DataProfile = {
  hasRealData: true,
  datasets: [
    {
      name: 'counts.csv',
      rowCount: 3,
      columns: [{ name: 'n', type: 'number', sampleValues: [1], nullRate: 0 }],
      numericSummaries: [{ column: 'n', min: 1, max: 3, mean: 2 }],
      rows: [{ n: 1 }, { n: 2 }, { n: 3 }],
      rowsTruncated: false,
      suggestedAngles: ['summary:n'],
    },
  ],
  textArtifacts: [],
};

const input: GenerateInput = {
  aspectRatio: '4:5',
  files: [],
  languageId: 'zh',
  languageLabel: 'Chinese',
  pageCount: 1,
  prompt: '分析海豚的数量',
};

describe('creationPlanDataMode', () => {
  it('is illustrative when nothing was uploaded', () => {
    expect(creationPlanDataMode(emptyProfile)).toBe('illustrative');
  });

  it('is uploaded when a dataset exists', () => {
    expect(creationPlanDataMode(uploadedProfile)).toBe('uploaded');
  });

  it('is uploaded when only a text artifact exists', () => {
    expect(
      creationPlanDataMode({
        hasRealData: false,
        datasets: [],
        textArtifacts: [{ name: 'notes.pdf', preview: 'Dolphin count 12,400' }],
      }),
    ).toBe('uploaded');
  });
});

describe('buildCreationPlanSystemPrompt', () => {
  it('tells the model to invent sample numbers when dataMode is illustrative', () => {
    const system = buildCreationPlanSystemPrompt();
    expect(system).toContain('dataMode "illustrative"');
    expect(system).toContain('Invent a complete, plausible sample dataset');
    expect(system).toMatch(/never write that data is missing/i);
    expect(system).toContain('dataMode "uploaded"');
    expect(system).toMatch(/never invent factual numbers/i);
    expect(system).toContain('series MUST be number[][]');
    expect(system).toContain('never [1,2,3]');
  });
});

describe('buildCreationPlanRetryPrompt', () => {
  it('keeps the original prompt and appends the concrete validation errors', () => {
    const retry = buildCreationPlanRetryPrompt('original plan request', 'pages.0.data: Expected array');
    expect(retry).toContain('original plan request');
    expect(retry).toContain('pages.0.data: Expected array');
    expect(retry).toContain('number[][]');
  });
});

describe('buildCreationPlanUserPrompt', () => {
  it('pins illustrative mode when the profile has no files', () => {
    const prompt = buildCreationPlanUserPrompt(emptyProfile, input);
    expect(prompt).toContain('"dataMode": "illustrative"');
    expect(prompt).toContain('Invent plausible illustrative numbers');
    expect(prompt).toContain('分析海豚的数量');
  });

  it('pins uploaded mode when a dataset exists', () => {
    const prompt = buildCreationPlanUserPrompt(uploadedProfile, input);
    expect(prompt).toContain('"dataMode": "uploaded"');
    expect(prompt).toContain('Do not invent.');
  });
});
