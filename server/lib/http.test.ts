import { afterEach, describe, expect, it, vi } from 'vitest';
import { InsufficientCreditsError } from '../../api/_lib/credits';
import { RateLimitedError } from '../../api/_lib/rateLimit';
import { GenerationError } from '../../src/lib/generation/errors';
import { internalErrorResponse, publicErrorMessage } from './http';

/**
 * Guards the rule that upstream failure text never reaches the browser.
 * Author: Mike
 */
describe('internalErrorResponse', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('replaces the thrown message with the fixed fallback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = internalErrorResponse(
      'api/test',
      new Error('duplicate key value violates unique constraint "projects_pkey"'),
      { code: 'TEST_FAILED', message: 'Could not load.' },
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      code: 'TEST_FAILED',
      message: 'Could not load.',
    });
  });

  it('logs the original error with the caller context', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('gateway model gpt-image-2 quota exceeded');
    internalErrorResponse('api/test', error, { code: 'X', message: 'Nope.' }, { userId: 'u1' });

    expect(logged).toHaveBeenCalledWith('[api/test] failed', { error, userId: 'u1' });
  });

  it('honours a non-500 status', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      internalErrorResponse('api/test', new Error('x'), {
        code: 'X',
        message: 'Nope.',
        status: 400,
      }).status,
    ).toBe(400);
  });
});

describe('publicErrorMessage', () => {
  it('keeps messages from the curated error types', () => {
    expect(
      publicErrorMessage(new GenerationError('LLM_FAILED', 'AI returned no pages.'), 'Failed.'),
    ).toBe('AI returned no pages.');
    expect(publicErrorMessage(new RateLimitedError(60), 'Failed.')).toBe(
      new RateLimitedError(60).message,
    );
    expect(publicErrorMessage(new InsufficientCreditsError(10, 2), 'Failed.')).toBe(
      new InsufficientCreditsError(10, 2).message,
    );
  });

  it('drops messages from anything else', () => {
    expect(publicErrorMessage(new Error('relation "projects" does not exist'), 'Failed.')).toBe(
      'Failed.',
    );
    expect(publicErrorMessage('boom', 'Failed.')).toBe('Failed.');
  });
});
