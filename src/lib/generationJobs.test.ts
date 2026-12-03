import { describe, expect, it } from 'vitest';
import {
  formatGenerationFailure,
  formatGenerationStage,
  isJobStale,
  STALE_JOB_MS,
} from './generationJobs';

describe('generationJobs helpers', () => {
  it('formats page and named stages', () => {
    expect(formatGenerationStage('page_2_of_5')).toBe('Generating page 2 of 5…');
    expect(formatGenerationStage('planning')).toBe('Planning the story…');
    expect(formatGenerationStage('generating_layouts')).toBe('Designing page layouts…');
    expect(formatGenerationStage('generating_assets')).toBe('Generating visual assets…');
    expect(formatGenerationStage('queued')).toBe('Queued…');
  });

  it('prefers the stored job error and clamps long text', () => {
    const now = new Date().toISOString();
    expect(
      formatGenerationFailure({
        createdAt: now,
        errorMessage: '  The model  rejected the draft.  ',
        status: 'failed',
      }),
    ).toBe('The model rejected the draft.');
    expect(
      formatGenerationFailure({
        createdAt: now,
        errorMessage: 'x'.repeat(200),
        status: 'failed',
      }),
    ).toBe(`${'x'.repeat(159)}…`);
    expect(
      formatGenerationFailure({
        createdAt: now,
        errorMessage: null,
        status: 'failed',
      }),
    ).toBe('Generation failed.');
    const stale = new Date(Date.now() - STALE_JOB_MS - 1000).toISOString();
    expect(
      formatGenerationFailure({
        createdAt: stale,
        errorMessage: null,
        status: 'running',
      }),
    ).toBe('Generation stalled. You can try again.');
  });

  it('detects stale non-terminal jobs', () => {
    const old = new Date(Date.now() - STALE_JOB_MS - 1000).toISOString();
    expect(isJobStale({ createdAt: old, status: 'running' })).toBe(true);
    expect(isJobStale({ createdAt: old, status: 'succeeded' })).toBe(false);
    expect(
      isJobStale({ createdAt: new Date().toISOString(), status: 'queued' }),
    ).toBe(false);
  });
});
