import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authHeaders = vi.fn();

vi.mock('./apiAuth', () => ({
  authHeaders: (...args: unknown[]) => authHeaders(...args),
}));

describe('rewriteUserText', () => {
  beforeEach(() => {
    vi.resetModules();
    authHeaders.mockReset();
    authHeaders.mockResolvedValue(new Headers({ Authorization: 'Bearer token-1' }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts prompt, content, and currentStyle, then returns the artistic text patch', async () => {
    const payload = {
      content: 'Shorter welcome',
      color: '#ef4444',
      fontFamily: '"Pacifico", cursive',
      fontSize: 56,
      fontWeight: 400,
      curveAmount: 20,
    };
    const fetchMock = vi.fn().mockResolvedValue({
      headers: new Headers({ 'x-credits-balance': '99' }),
      ok: true,
      json: async () => payload,
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rewriteUserText } = await import('./rewriteUserText');
    const result = await rewriteUserText({
      prompt: '  Make it more concise  ',
      content: 'Welcome to our product launch event',
      currentStyle: {
        color: '#111827',
        fontFamily: 'Inter',
        fontSize: 32,
        fontWeight: 600,
        curveAmount: 0,
      },
    });

    expect(authHeaders).toHaveBeenCalledWith({ 'Content-Type': 'application/json' });
    expect(fetchMock).toHaveBeenCalledWith('/api/text/rewrite', {
      method: 'POST',
      headers: expect.any(Headers),
      body: JSON.stringify({
        prompt: 'Make it more concise',
        content: 'Welcome to our product launch event',
        currentStyle: {
          color: '#111827',
          fontFamily: 'Inter',
          fontSize: 32,
          fontWeight: 600,
          curveAmount: 0,
        },
      }),
    });
    expect(result).toEqual(payload);
  });

  it('rejects prompts longer than 500 characters before calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { rewriteUserText, AI_TEXT_REWRITE_MAX_CHARS } = await import('./rewriteUserText');
    await expect(
      rewriteUserText({
        prompt: 'x'.repeat(AI_TEXT_REWRITE_MAX_CHARS + 1),
        content: 'Hi',
      }),
    ).rejects.toThrow(/500/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws the API error message when the request fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      headers: new Headers(),
      ok: false,
      json: async () => ({ message: 'Prompt is required.' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rewriteUserText } = await import('./rewriteUserText');
    await expect(
      rewriteUserText({ prompt: 'rewrite', content: 'Hi' }),
    ).rejects.toThrow('Prompt is required.');
  });
});
